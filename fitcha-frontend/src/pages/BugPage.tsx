/**
 * Карточка бага: Э-06 и её варианты по статусу (Э-08…Э-11).
 * АД-03: «Проверить доступ, вычислить доступные действия (allowedActions)».
 *
 * Неделя 1: карточка только показывает данные и список доступных действий,
 * который вычисляет сервер (BugWorkflow). Сами действия (СД-2) подключаются на неделе 2.
 */
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getBug, getBugHistory } from "../api/endpoints";
import type { BugDetails, BugEvent } from "../api/types";
import { PriorityLabel, StatusBadge } from "../components/Badges";
import { Stepper } from "../components/Stepper";
import {
  ACTION_LABEL,
  EVENT_LABEL,
  formatDate,
  formatDateTime,
  REJECTION_LABEL,
  ROLE_LABEL,
  STATUS_LABEL,
} from "../labels";

export function BugPage() {
  const { id } = useParams();
  const location = useLocation();
  const created = (location.state as { created?: string } | null)?.created;

  const [bug, setBug] = useState<BugDetails | null>(null);
  const [history, setHistory] = useState<BugEvent[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [tab, setTab] = useState<"comments" | "history">("history");

  useEffect(() => {
    setBug(null);
    setError(null);
    // Два запроса параллельно: карточка и история
    Promise.all([getBug(id!), getBugHistory(id!)])
      .then(([b, h]) => {
        setBug(b);
        setHistory(h);
      })
      .catch((e: ApiError) => setError(e));
  }, [id]);

  if (error) {
    // АД-03: [не участник] → «Нет доступа к этому багу» (403); нет бага → 404
    return (
      <div className="empty-state card">
        <h2>{error.status === 403 ? "Нет доступа к этому багу" : error.status === 404 ? "Баг не найден" : "Ошибка"}</h2>
        <p className="muted">{error.message}</p>
        <Link to="/bugs">Вернуться к списку багов</Link>
      </div>
    );
  }
  if (!bug) return <div className="page-loading">Загрузка…</div>;

  // Кнопки переходов (без комментария и файла — у них своё место на карточке)
  const actions = bug.allowedActions.filter((a) => a !== "COMMENT" && a !== "ADD_ATTACHMENT");

  return (
    <div>
      {created && <div className="banner banner-success">Баг {created} создан. Менеджеры ПО получили уведомление.</div>}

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
            <h4>Вложения</h4>
            <p className="muted small">Вложения (UC-08) появятся на неделе 3</p>
          </div>

          <div className="card">
            <div className="tabs-line">
              <button className={tab === "comments" ? "active" : ""} onClick={() => setTab("comments")}>
                Комментарии
              </button>
              <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>
                История ({history.length})
              </button>
            </div>
            <div className="section">
              {tab === "comments" ? (
                <p className="muted">Комментарии (UC-04, АД-04) появятся на неделе 3</p>
              ) : (
                <ul className="history">
                  {history.map((e) => (
                    <li key={e.id}>
                      <span className="muted small">{formatDateTime(e.createdAt)}</span>
                      <div>
                        <b>{e.authorName}</b> {EVENT_LABEL[e.type]}
                        {e.fromStatus && e.toStatus && (
                          <span className="muted">
                            {" "}
                            · {STATUS_LABEL[e.fromStatus]} → {STATUS_LABEL[e.toStatus]}
                          </span>
                        )}
                        {e.details && <div className="history-details">{e.details}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <aside className="bug-side">
          <div className="card section panel-actions">
            <h3>Доступные вам действия</h3>
            {actions.length === 0 ? (
              <p className="muted small">
                {bug.myRoles.length === 0
                  ? "Вы не участник этого ПО"
                  : "Для вашей роли в этом статусе действий нет — только просмотр и комментарии"}
              </p>
            ) : (
              <>
                <div className="action-buttons">
                  {actions.map((a) => (
                    <button
                      key={a}
                      className={a === "REJECT" || a === "RETURN" ? "btn btn-danger-outline" : "btn btn-primary"}
                      disabled
                      title="Действие подключается на неделе 2 (СД-2)"
                    >
                      {ACTION_LABEL[a]}
                    </button>
                  ))}
                </div>
                <p className="muted small">
                  Список вычислил сервер (BugWorkflow.allowedActions). Сами действия — неделя 2.
                </p>
              </>
            )}
          </div>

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
              <dt>Коммиты / MR</dt>
              <dd>—</dd>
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
