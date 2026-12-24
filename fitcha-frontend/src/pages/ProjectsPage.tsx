import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { changeProject, createProject, getProject, listProjects } from "../api/endpoints";
import type { ProjectDetails, Release, Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ROLE_LABEL } from "../labels";

const roles: Role[] = ["DEVELOPER", "TESTER"];
const emptyProject = { name: "", description: "", repositoryUrl: "" };

function RoleFields({ selected, onChange, disabled }: {
  selected: Role[]; onChange: (roles: Role[]) => void; disabled?: boolean;
}) {
  return <div className="role-fields">{roles.map((role) => (
    <label key={role}>
      <input type="checkbox" checked={selected.includes(role)} disabled={disabled}
        onChange={(e) => onChange(e.target.checked ? [...selected, role] : selected.filter((item) => item !== role))} />
      {ROLE_LABEL[role]}
    </label>
  ))}</div>;
}

function ProjectFields({ value, onChange, disabled }: {
  value: typeof emptyProject; onChange: (value: typeof emptyProject) => void; disabled?: boolean;
}) {
  return <>
    <div className="grid-2">
      <label className="field-label">Название *<input required minLength={2} maxLength={100} disabled={disabled}
        value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></label>
      <label className="field-label">Ссылка на репозиторий<input type="url" maxLength={500} disabled={disabled}
        value={value.repositoryUrl} onChange={(e) => onChange({ ...value, repositoryUrl: e.target.value })} /></label>
    </div>
    <label className="field-label">Описание<textarea maxLength={1000} disabled={disabled}
      value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })} /></label>
  </>;
}

export function ProjectsPage() {
  const { refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const selected = params.get("id");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [projects, setProjects] = useState<Awaited<ReturnType<typeof listProjects>>>([]);
  const [project, setProject] = useState<ProjectDetails | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [newProject, setNewProject] = useState(emptyProject);
  const [createError, setCreateError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    listProjects(includeArchived).then((list) => {
      if (active) setProjects(list);
    }).catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [includeArchived, revision]);

  const selectedId = selected ?? projects[0]?.id;
  useEffect(() => {
    let active = true;
    if (selectedId) getProject(selectedId).then((item) => {
      if (active) setProject(item);
    }).catch((e: Error) => {
      if (active) { setProject(null); setError(e.message); }
    });
    return () => { active = false; };
  }, [selectedId, revision]);

  async function mutate(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
      setRevision((value) => value + 1);
      void refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить изменения");
      return false;
    } finally { setBusy(false); }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCreateError("");
    try {
      const { id } = await createProject(newProject);
      dialog.current?.close();
      setParams({ id });
      setRevision((value) => value + 1);
      void refresh();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Не удалось создать ПО");
    } finally { setBusy(false); }
  }

  return <div className="projects-layout">
    <aside className="card section">
      <div className="project-heading"><h2>ПО</h2><button className="btn btn-secondary" onClick={() => {
        setNewProject(emptyProject); setCreateError(""); dialog.current?.showModal();
      }}>+ Новое ПО</button></div>
      <label className="check"><input type="checkbox" checked={includeArchived} onChange={(e) => {
        setIncludeArchived(e.target.checked);
        if (!e.target.checked && project?.status === "ARCHIVED") setParams({});
      }} /> Показать архивные</label>
      <ul className="project-list">{projects.map((item) => <li key={item.id}>
        <button className={item.id === selectedId ? "selected" : ""} onClick={() => {
          setError(""); setParams({ id: item.id });
        }}>
          <strong>{item.name}</strong>
          <span>{item.status === "ARCHIVED" ? "Архив · только чтение" : `${item.myRoles?.map((role) => ROLE_LABEL[role]).join(", ")} · открытых багов: ${item.openBugs}`}</span>
        </button>
      </li>)}</ul>
    </aside>
    <div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {project?.id === selectedId && project && <ProjectEditor key={project.id + revision} project={project} busy={busy} mutate={mutate}
        onArchive={() => setIncludeArchived(true)} />}
      {!selectedId && !projects.length && <div className="card section">Доступное ПО появится здесь.</div>}
    </div>
    <dialog ref={dialog} className="card project-dialog">
      <form className="form" onSubmit={(e) => void create(e)}>
        <h2>Новое ПО</h2>
        {createError && <p className="banner banner-error" role="alert">{createError}</p>}
        <ProjectFields value={newProject} onChange={setNewProject} />
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => dialog.current?.close()}>Отмена</button>
          <button className="btn btn-primary" disabled={busy}>Создать ПО</button>
        </div>
      </form>
    </dialog>
  </div>;
}

function ProjectEditor({ project, busy, mutate, onArchive }: {
  project: ProjectDetails; busy: boolean; mutate: (work: () => Promise<void>) => Promise<boolean>; onArchive: () => void;
}) {
  const [details, setDetails] = useState({
    name: project.name, description: project.description ?? "", repositoryUrl: project.repositoryUrl ?? "",
  });
  const [email, setEmail] = useState("");
  const [newRoles, setNewRoles] = useState<Role[]>(["TESTER"]);
  const [release, setRelease] = useState({ version: "", plannedDate: "", status: "PLANNED" as Release["status"] });
  const locked = !project.canManage || busy;
  const run = (suffix: string, method: "POST" | "PATCH" | "DELETE", body?: Record<string, unknown>) =>
    mutate(() => changeProject(project.id + suffix, method, body));

  return <>
    <div className="project-heading">
      <h1>{project.name}</h1>
      {project.status === "ARCHIVED" && project.myRoles.includes("MANAGER") &&
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run("/restore", "POST")}>Восстановить ПО</button>}
      {project.status === "ARCHIVED" && <span className="muted">Архив · только чтение</span>}
      {project.canManage && <button className="btn btn-secondary" disabled={busy} onClick={async () => {
        if (window.confirm("Архивировать ПО? Оно станет доступно только для чтения.") && await run("/archive", "POST")) onArchive();
      }}>Архивировать ПО</button>}
    </div>
    <form className="card section form project-section" onSubmit={(e) => { e.preventDefault(); void run("", "PATCH", details); }}>
      <h2>Данные ПО</h2>
      <ProjectFields value={details} onChange={setDetails} disabled={locked} />
      {project.canManage && <button className="btn btn-primary" disabled={busy}>Сохранить изменения</button>}
    </form>
    <section className="card section project-section">
      <h2>Участники и роли</h2>
      {project.members.map((member) => <div className="project-row" key={member.userId}>
        <span><strong>{member.fullName}</strong><br /><span className="muted">{member.email}</span>
          {member.roles.includes("MANAGER") && <><br /><span className="muted">{ROLE_LABEL.MANAGER}</span></>}
        </span>
        <RoleFields selected={member.roles.filter((role) => role !== "MANAGER")} disabled={locked} onChange={(next) => {
          void run(`/members/${member.userId}`, "PATCH", { roles: next });
        }} />
        {project.canManage && !member.roles.includes("MANAGER") && <button className="btn btn-secondary" disabled={busy}
          onClick={() => void run(`/members/${member.userId}`, "DELETE")}>Удалить</button>}
      </div>)}
      {project.canManage && <form className="project-row" onSubmit={(e) => { e.preventDefault(); void run("/members", "POST", { email, roles: newRoles }); }}>
        <label className="field-label">Email нового участника<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <RoleFields selected={newRoles} onChange={setNewRoles} />
        <button className="btn btn-secondary" disabled={busy || !newRoles.length}>Добавить</button>
      </form>}
    </section>
    <section className="card section project-section">
      <h2>Релизы</h2>
      {project.releases.map((item) => <div className="project-row" key={item.id}>
        <strong>{item.version}</strong><span>{item.plannedDate ?? "—"}</span>
        {project.canManage ? (
          <select aria-label={`Статус релиза ${item.version}`} disabled={locked} value={item.status}
          onChange={(e) => void run(`/releases/${item.id}`, "PATCH", { status: e.target.value })}>
          {item.status === "PLANNED" && <option value="PLANNED">Планируется</option>}
          <option value="RELEASED">Выпущен</option>
          </select>
        ) : (
          <span>{item.status === "RELEASED" ? "Выпущен" : "Планируется"}</span>
        )}
        {project.canManage && <button className="btn btn-secondary" disabled={busy} onClick={() => void run(`/releases/${item.id}`, "DELETE")}>Удалить</button>}
      </div>)}
      {project.canManage && <form className="project-row" onSubmit={(e) => { e.preventDefault(); void run("/releases", "POST", release); }}>
        <label className="field-label">Версия *<input required maxLength={20} value={release.version} onChange={(e) => setRelease({ ...release, version: e.target.value })} /></label>
        <label className="field-label">Плановая дата<input type="date" value={release.plannedDate} onChange={(e) => setRelease({ ...release, plannedDate: e.target.value })} /></label>
        <label className="field-label">Статус<select value={release.status} onChange={(e) => setRelease({ ...release, status: e.target.value as Release["status"] })}>
          <option value="PLANNED">Планируется</option><option value="RELEASED">Выпущен</option>
        </select></label>
        <button className="btn btn-secondary" disabled={busy}>Добавить релиз</button>
      </form>}
    </section>
  </>;
}
