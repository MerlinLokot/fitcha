import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../api/client";
import { getPlanningOptions, getProject, runBugAction } from "../api/endpoints";
import type { BugCommand, BugDetails, PlanningOptions, RejectionReason, Release } from "../api/types";
import { ACTION_LABEL, formatDate, PRIORITIES, PRIORITY_LABEL, REJECTION_LABEL } from "../labels";

import { FilePicker } from "./Attachments";

type Props = { bug: BugDetails; onChange: (bug: BugDetails) => void; onReload: () => void; submissionNote?: string | null };
type FormAction = BugCommand["action"];

export function BugActions({ bug, onChange, onReload, submissionNote }: Props) {
  const canPlan = bug.allowedActions.includes("PLAN");
  const canReplan = bug.allowedActions.includes("REPLAN");
  const canReject = bug.allowedActions.includes("REJECT");
  const canTake = bug.allowedActions.includes("TAKE");
  const canSubmit = bug.allowedActions.includes("SUBMIT");
  const canReview = bug.allowedActions.includes("CLOSE") || bug.allowedActions.includes("RETURN");
  const [releases, setReleases] = useState<Release[]>();
  const [releaseError, setReleaseError] = useState("");
  const [links, setLinks] = useState([""]);
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [assigneeId, setAssigneeId] = useState(bug.assignee?.id ?? "");
  const [options, setOptions] = useState<PlanningOptions>();
  const [optionsError, setOptionsError] = useState("");
  const [reason, setReason] = useState<RejectionReason | "">("");
  const [running, setRunning] = useState<FormAction>();
  const [failure, setFailure] = useState<{ action: FormAction; error: ApiError }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const showPlan = canPlan || (canReplan && editing);
  const planAction = canPlan ? "PLAN" : "REPLAN";

  useEffect(() => {
    if (!showPlan) return;
    let active = true;
    setOptionsError("");
    getPlanningOptions(bug.id).then((response) => {
      if (active) setOptions(response);
    }, (error: Error) => {
      if (active) setOptionsError(error.message);
    });
    return () => { active = false; };
  }, [bug.id, showPlan]);

  useEffect(() => {
    if (!canSubmit) return;
    let active = true;
    getProject(bug.project.id).then((project) => {
      if (active) setReleases(project.releases);
    }, (error: Error) => {
      if (active) setReleaseError(error.message);
    });
    return () => { active = false; };
  }, [bug.project.id, canSubmit]);

  async function submit(command: BugCommand) {
    setRunning(command.action);
    setFailure(undefined);
    try {
      const updated = await runBugAction(bug.id, command, command.action === "RETURN" ? files : []);
      dialog.current?.close();
      onChange(updated);
    } catch (error) {
      setFailure({ action: command.action, error: error instanceof ApiError ? error : new ApiError(0, "UNKNOWN", "Не удалось выполнить действие") });
    } finally {
      setRunning(undefined);
    }
  }

  function sendPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({
      action: planAction, version: bug.version, assigneeId: String(form.get("assigneeId") ?? ""),
      deadline: String(form.get("deadline") ?? ""), priority: String(form.get("priority") ?? ""),
      planningBasis: String(form.get("planningBasis") ?? ""),
    });
  }

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({
      action: "REJECT", version: bug.version, rejectionReason: reason as RejectionReason,
      duplicateOfId: String(form.get("duplicateOfId") ?? ""), planningBasis: String(form.get("planningBasis") ?? ""),
    });
  }

  function message(action: FormAction) {
    if (failure?.action !== action) return null;
    return (
      <div className="banner banner-error" role="alert">
        {failure.error.message}
        {Object.keys(failure.error.fields).length > 0 && <ul>{Object.entries(failure.error.fields).map(([field, value]) => <li key={field}>{value}</li>)}</ul>}
        {failure.error.status === 409 && <button type="button" className="btn btn-link" onClick={() => {
          dialog.current?.close();
          onReload();
        }}>Обновить карточку</button>}
      </div>
    );
  }

  if (!canPlan && !canReplan && !canReject && !canTake && !canSubmit && !canReview) return null;
  return (
    <>
      {canSubmit && <section className="card section panel-actions">
        <h3>Передача на проверку</h3>
        <form className="bug-action-form" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void submit({
            action: "SUBMIT", version: bug.version, links: links.map((url) => url.trim()).filter(Boolean),
            releaseId: String(form.get("releaseId") ?? ""), note,
          });
        }}>
          {message("SUBMIT")}
          {releaseError && <p className="field-error" role="alert">{releaseError}</p>}
          {links.map((url, i) => <div className="project-row" key={i}>
            <label>Ссылка на коммит / MR<input type="url" maxLength={2000} value={url}
              onChange={(e) => setLinks(links.map((item, index) => index === i ? e.target.value : item))} /></label>
            {links.length > 1 && <button type="button" className="btn btn-link" aria-label="Убрать ссылку"
              onClick={() => setLinks(links.filter((_, index) => index !== i))}>Удалить</button>}
          </div>)}
          <button type="button" className="btn btn-link" disabled={links.length >= 10} onClick={() => setLinks([...links, ""])}>+ Добавить ссылку</button>
          <label>Релиз исправления *
            <select name="releaseId" required defaultValue={bug.fixedIn?.id ?? ""}>
              <option value="">Выберите релиз</option>
              {releases?.map((release) => <option key={release.id} value={release.id}>{release.version}</option>)}
            </select>
          </label>
          {releases?.length === 0 && <p className="muted">Попросите менеджера добавить релиз в этом ПО.</p>}
          <label>Комментарий для тестировщика<textarea maxLength={2000} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button className="btn btn-primary btn-block" disabled={!!running || !releases?.length || !links.some((url) => url.trim())}>Передать на проверку</button>
        </form>
      </section>}
      {canReview && <section className="card section panel-actions">
        <h3>Проверка исправления</h3>
        <p>Релиз исправления: {bug.fixedIn?.version ?? "—"}</p>
        {submissionNote && <p className="pre">{submissionNote}</p>}
        <div className="bug-action-form">
          {message("CLOSE")}
          <FilePicker files={files} onChange={setFiles} disabled={!!running} />
          {message("RETURN")}
          <label>Комментарий / причина возврата<textarea maxLength={2000} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" disabled={!!running || !!files.length} onClick={() => void submit({ action: "CLOSE", version: bug.version, note })}>Закрыть баг</button>
            <button type="button" className="btn btn-secondary" disabled={!!running || !note.trim()} onClick={() => void submit({ action: "RETURN", version: bug.version, note })}>Вернуть на доработку</button>
          </div>
        </div>
      </section>}
      {canTake && (
        <section className="card section panel-actions">
          <h3>Ваша задача</h3>
          <p>Вы назначены ответственным. Дедлайн — {formatDate(bug.deadline)}.</p>
          {message("TAKE")}
          <button type="button" className="btn btn-primary btn-block" disabled={!!running}
            onClick={() => void submit({ action: "TAKE", version: bug.version })}>Взять в работу</button>
        </section>
      )}
      {(canPlan || canReplan || canReject) && (
        <section className="card section panel-actions">
          <h3>Планирование исправления</h3>
          {canReplan && !editing && <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Изменить план</button>}
          {showPlan && (
            <form className="bug-action-form" onSubmit={sendPlan} noValidate>
              {message(planAction)}
              {optionsError && <p className="field-error" role="alert">{optionsError}</p>}
              <label>Ответственный *
                <select name="assigneeId" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={!options}>
                  <option value="">{options ? "Выберите разработчика" : "Загрузка разработчиков…"}</option>
                  {bug.assignee && !options?.developers.some((item) => item.id === bug.assignee?.id) &&
                    <option value={bug.assignee.id} disabled>{bug.assignee.fullName}</option>}
                  {options?.developers.map((item) => <option value={item.id} key={item.id}>{item.fullName} · {item.activeAssignments}</option>)}
                </select>
              </label>
              <div className="grid-2">
                <label>Дедлайн *<input type="date" name="deadline" min={options?.today} defaultValue={bug.deadline ?? ""} /></label>
                <label>Приоритет
                  <select name="priority" defaultValue={bug.priority}>
                    {PRIORITIES.map((priority) => <option value={priority} key={priority}>{PRIORITY_LABEL[priority]}</option>)}
                  </select>
                </label>
              </div>
              <label>Основание решения *
                <textarea name="planningBasis" rows={3} defaultValue={canPlan ? "" : bug.planningBasis ?? ""}
                  placeholder="Почему и в каком порядке исправлять" />
              </label>
              <button className="btn btn-primary btn-block" disabled={!!running || !options}>
                {canPlan ? "Запланировать" : "Сохранить план"}
              </button>
            </form>
          )}
          {canReject && <div className="bug-reject-trigger">
            <button type="button" className="btn btn-danger-outline" disabled={!!running} onClick={() => {
              setReason("");
              setFailure(undefined);
              dialog.current?.querySelector("form")?.reset();
              dialog.current?.showModal();
            }}>{ACTION_LABEL.REJECT}</button>
          </div>}
        </section>
      )}
      {canReject && (
        <dialog ref={dialog} className="bug-reject-dialog card" aria-labelledby="bug-reject-title"
          onCancel={(event) => { if (running) event.preventDefault(); }}>
          <form className="bug-action-form" onSubmit={reject} noValidate>
            <h2 id="bug-reject-title">Отклонение бага {bug.key}</h2>
            <p className="muted">Баг получит статус «Отклонён».</p>
            {message("REJECT")}
            <fieldset>
              <legend>Причина *</legend>
              {Object.entries(REJECTION_LABEL).map(([value, label]) => (
                <label className="check" key={value}>
                  <input type="radio" name="rejectionReason" value={value} checked={reason === value}
                    onChange={() => setReason(value as RejectionReason)} /> {label}
                </label>
              ))}
            </fieldset>
            {reason === "DUPLICATE" && <label>Номер исходного бага *<input name="duplicateOfId" placeholder="BUG-118" /></label>}
            <label>Основание *<textarea name="planningBasis" rows={3} /></label>
            <div className="bug-reject-trigger">
              <button type="button" className="btn btn-secondary" disabled={!!running} onClick={() => dialog.current?.close()}>Отмена</button>
              <button className="btn btn-danger-outline" disabled={!!running}>Отклонить баг</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
