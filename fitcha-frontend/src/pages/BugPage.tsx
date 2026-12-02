import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getBug, getBugHistory } from "../api/endpoints";
import type { BugDetails, BugEvent } from "../api/types";
import { PriorityLabel, StatusBadge } from "../components/Badges";
import { Stepper } from "../components/Stepper";
import { BugActions } from "../components/BugActions";
import {
  formatDate,
  formatDateTime,
  REJECTION_LABEL,
  ROLE_LABEL,
} from "../labels";

export function BugPage() {
  const { id } = useParams();
  return <BugDetailsView key={id} id={id!} />;
}

function BugDetailsView({ id }: { id: string }) {
  const location = useLocation();
  const created = (location.state as { created?: string } | null)?.created;

  const [bug, setBug] = useState<BugDetails | null>(null);
  const [history, setHistory] = useState<BugEvent[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [updated, setUpdated] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historyRequest = useRef(0);

  useEffect(() => {
    let active = true;
    setBug(null);
    setError(null);
    setHistoryError("");
    Promise.all([getBug(id), getBugHistory(id)])
      .then(([b, h]) => {
        if (!active) return;
        setBug(b);
        setHistory(h);
      })
      .catch((e: ApiError) => { if (active) setError(e); });
    return () => { active = false; historyRequest.current++; };
  }, [id, reload]);

  if (error) {
    return (
      <div className="empty-state card">
        <h2>{error.status === 403 ? "Нет доступа к этому багу" : error.status === 404 ? "Баг не найден" : "Ошибка"}</h2>
        <p className="muted">{error.message}</p>
        <Link to="/bugs">Вернуться к списку багов</Link>
      </div>
    );
  }
  if (!bug) return <div className="page-loading">Загрузка…</div>;

  return (
    <div>
      {created && !updated && <div className="banner banner-success">Баг {created} создан.</div>}
      {updated && <div className="banner banner-success" role="status">Изменения сохранены</div>}

      <div className="breadcrumbs">
        <Link to="/bugs">Баги</Link> / {bug.key}
      </div>
      <h1 className="bug-heading">
        <span className="muted">{bug.key}</span> {bug.title}
      </h1>
      <div className="bug-meta">
        <StatusBadge status={bug.status} />
        <PriorityLabel priority={bug.priority} />
        <span className="muted small">
          {bug.project.name}
          {bug.foundIn && ` · найден в ${bug.foundIn.version}`} · создал(а) {bug.author.fullName},{" "}
          {formatDateTime(bug.createdAt)}
        </span>
      </div>

      <div className="card">
        <Stepper status={bug.status} />
      </div>

      <div className="bug-layout">
        <div className="bug-main">
          <div className="card section">
            {bug.description && (
              <>
                <h4>Описание</h4>
                <p className="pre">{bug.description}</p>
              </>
            )}
            <h4>Шаги воспроизведения</h4>
            <p className="pre">{bug.stepsToReproduce}</p>
            <div className="grid-2">
              <div className="result-box">
                <h4>Ожидаемый результат</h4>
                <p className="pre">{bug.expectedResult}</p>
              </div>
              <div className="result-box">
                <h4>Фактический результат</h4>
                <p className="pre">{bug.actualResult}</p>
              </div>
            </div>
            {bug.environment && (
              <>
                <h4>Окружение</h4>
                <p>{bug.environment}</p>
              </>
            )}
          </div>

          <div className="card">
            <div className="tabs-line">
              <span className="current-history">История ({history.length})</span>
            </div>
            <div className="section">
              {historyError && <p className="field-error" role="alert">{historyError}</p>}
                <ul className="history">
                  {history.map((e) => (
                    <li key={e.id}>
                      <span className="muted small">{formatDateTime(e.createdAt)}</span>
                      <div>
                        <b>{e.authorName}</b> {e.summary}
                        {e.details && <div className="history-details">{e.details}</div>}
                        {e.toStatus && <StatusBadge status={e.toStatus} />}
                      </div>
                    </li>
                  ))}
                </ul>
            </div>
          </div>
        </div>

        <aside className="bug-side">
          {bug.closedAt && bug.status === "CLOSED" && <div className="banner banner-success">Баг закрыт {formatDateTime(bug.closedAt)}</div>}
          <BugActions key={bug.version} bug={bug} submissionNote={history.filter((event) => event.type === "SUBMITTED").at(-1)?.details} onReload={() => setReload((value) => value + 1)}
            onChange={(next) => {
              setBug(next);
              setUpdated(true);
              setHistoryError("");
              const current = ++historyRequest.current;
              void getBugHistory(id).then((events) => {
                if (current === historyRequest.current) setHistory(events);
              }, () => {
                if (current === historyRequest.current) setHistoryError("Не удалось обновить историю. Обновите страницу.");
              });
            }} />

          <div className="card section">
            <h3>Планирование</h3>
            <dl>
              <dt>Ответственный</dt>
              <dd>{bug.assignee?.fullName ?? "—"}</dd>
              <dt>Дедлайн</dt>
              <dd className={bug.overdue ? "overdue" : ""}>
                {formatDate(bug.deadline)}
                {bug.overdue && " · просрочен"}
              </dd>
              <dt>Основание</dt>
              <dd className="pre">{bug.planningBasis ?? "—"}</dd>
            </dl>
          </div>

          {bug.status === "REJECTED" && (
            <div className="card section">
              <h3>Отклонение</h3>
              <dl>
                <dt>Причина</dt>
                <dd>{bug.rejectionReason ? REJECTION_LABEL[bug.rejectionReason] : "—"}</dd>
                {bug.duplicateOf && (
                  <>
                    <dt>Дубликат бага</dt>
                    <dd>
                      <Link to={`/bugs/${bug.duplicateOf.id}`}>{bug.duplicateOf.key}</Link>
                    </dd>
                  </>
                )}
              </dl>
            </div>
          )}

          <div className="card section">
            <h3>Исправление</h3>
            <dl>
              <dt>Релиз исправления</dt>
              <dd>{bug.fixedIn?.version ?? "—"}</dd>
              {bug.links.length > 0 && <>
                <dt>Коммиты / MR</dt>
                <dd>{bug.links.map((link) => <div key={link.id}><a href={link.url} target="_blank" rel="noreferrer">{link.label}</a></div>)}</dd>
              </>}
              <dt>Возвратов на доработку</dt>
              <dd>{bug.returnCount}</dd>
            </dl>
          </div>

          <div className="card section">
            <h3>Сведения</h3>
            <dl>
              <dt>ПО</dt>
              <dd>{bug.project.name}</dd>
              <dt>Найден в релизе</dt>
              <dd>{bug.foundIn?.version ?? "—"}</dd>
              <dt>Автор</dt>
              <dd>{bug.author.fullName}</dd>
              <dt>Ваша роль в ПО</dt>
              <dd>{bug.myRoles.map((r) => ROLE_LABEL[r]).join(", ") || "—"}</dd>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
