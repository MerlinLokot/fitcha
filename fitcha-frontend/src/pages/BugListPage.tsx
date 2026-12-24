import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { listBugs } from "../api/endpoints";
import type { BugListItem, BugStatus, Page, Priority } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PriorityLabel, StatusBadge } from "../components/Badges";
import { formatDate, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "../labels";

const TABS = [
  { id: "all", label: "Все баги" },
  { id: "assigned", label: "Назначены мне" },
  { id: "created", label: "Созданы мной" },
  { id: "review", label: "Ожидают проверки" },
] as const;

const SORTS = [
  { id: "deadline", label: "по дедлайну" },
  { id: "priority", label: "по приоритету" },
  { id: "created", label: "по дате создания" },
  { id: "number", label: "по номеру" },
];

function toApiParams(sp: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams();
  for (const key of ["projectId", "status", "priority", "q", "sort", "order", "page", "overdue"]) {
    const v = sp.get(key);
    if (v) p.set(key, v);
  }
  const tab = sp.get("tab");
  if (tab === "assigned") p.set("assignee", "me");
  if (tab === "created") p.set("author", "me");
  if (tab === "review") p.set("awaitingReview", "true");
  return p;
}

export function BugListPage() {
  const { me } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const created = (location.state as { created?: string } | null)?.created;
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState<Page<BugListItem> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(sp.get("q") ?? "");

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (sp.get("status") === "none" || sp.get("priority") === "none") {
      setData({ items: [], total: 0, page: 0, size: 25 });
      return;
    }
    listBugs(toApiParams(sp))
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [sp]);

  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== search) update({ q: search || null });
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  function update(changes: Record<string, string | null>, keepPage = false) {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!keepPage) next.delete("page");
    setSp(next);
  }

  function toggle<T extends string>(key: string, all: readonly T[], value: T) {
    const selected = sp.get(key);
    const current = selected ? all.filter((item) => selected.split(",").includes(item)) : [...all];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    update({ [key]: next.length === all.length ? null : next.join(",") || "none" });
  }
  const checked = (key: string, value: string) => !sp.get(key) || sp.get(key)!.split(",").includes(value);

  if (me && me.projects.length === 0) {
    return (
      <div className="empty-state card">
        <h2>Вы пока не участник ни одного ПО</h2>
        <p className="muted">
          Попросите менеджера проекта добавить вас в команду.
        </p>
      </div>
    );
  }

  const tab = sp.get("tab") ?? "all";
  const page = Number(sp.get("page") ?? 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <div className="list-layout">
      <aside className="card filters">
        <h3>Фильтры</h3>
        <label className="field-label">ПО</label>
        <select value={sp.get("projectId") ?? ""} onChange={(e) => update({ projectId: e.target.value || null })}>
          <option value="">Все ПО</option>
          {me?.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.status === "ARCHIVED" ? " (архив)" : ""}
            </option>
          ))}
        </select>

        <label className="field-label">Статус</label>
        {STATUSES.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" checked={checked("status", s)} onChange={() => toggle<BugStatus>("status", STATUSES, s)} />
            {STATUS_LABEL[s]}
          </label>
        ))}

        <label className="field-label">Приоритет</label>
        {PRIORITIES.map((p) => (
          <label key={p} className="check">
            <input
              type="checkbox"
              checked={checked("priority", p)}
              onChange={() => toggle<Priority>("priority", PRIORITIES, p)}
            />
            {PRIORITY_LABEL[p]}
          </label>
        ))}

        <label className="check check-gap">
          <input
            type="checkbox"
            checked={sp.get("overdue") === "true"}
            onChange={(e) => update({ overdue: e.target.checked ? "true" : null })}
          />
          Только просроченные
        </label>
        <button
          className="btn btn-secondary btn-block"
          onClick={() => {
            setSearch("");
            setSp(tab === "all" ? {} : { tab });
          }}
        >
          Сбросить фильтры
        </button>
      </aside>

      <section className="list-main">
        <div className="page-title">
          <h1>Баги</h1>
          {data && <span className="muted">{data.total}</span>}
        </div>

        <div className="tabs-pill">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => update({ tab: t.id === "all" ? null : t.id })}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="toolbar">
          <input
            className="search"
            placeholder="Поиск по номеру или названию"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={sp.get("sort") ?? "deadline"} onChange={(e) => update({ sort: e.target.value === "deadline" ? null : e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                Сортировка: {s.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-secondary"
            onClick={() => update({ order: sp.get("order") === "desc" ? null : "desc" })}>
            {sp.get("order") === "desc" ? "↓ По убыванию" : "↑ По возрастанию"}
          </button>
        </div>

        {created && <div className="banner banner-success">Баг {created} создан. Менеджеры ПО получили уведомление.</div>}
        {error && <div className="banner banner-error">{error}</div>}

        <div className="card table-card">
          <table className="bug-table">
            <thead>
              <tr>
                <th>Номер</th>
                <th>Название</th>
                <th>ПО · найден в</th>
                <th>Приоритет</th>
                <th>Статус</th>
                <th>Ответственный</th>
                <th>Дедлайн</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((b) => (
                <tr className="bug-row" key={b.id} onClick={(event) => {
                  if (event.target instanceof Element && !event.target.closest("a, button")) {
                    navigate(`/bugs/${b.id}`);
                  }
                }}>
                  <td>
                    <Link className="bug-key" to={`/bugs/${b.id}`}>{b.key}</Link>
                  </td>
                  <td className="bug-title"><Link to={`/bugs/${b.id}`}>{b.title}</Link></td>
                  <td className="muted">
                    {b.project.name}
                    {b.foundIn ? ` · ${b.foundIn}` : ""}
                  </td>
                  <td>
                    <PriorityLabel priority={b.priority} />
                  </td>
                  <td>
                    <StatusBadge status={b.status} />
                  </td>
                  <td>{b.assignee?.fullName ?? "—"}</td>
                  <td className={b.overdue ? "overdue" : ""}>
                    {formatDate(b.deadline)}
                    {b.overdue && <div className="overdue-label">Просрочен</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.items.length === 0 && <div className="table-empty">Баги не найдены</div>}
          {!data && !error && <div className="table-empty">Загрузка…</div>}
        </div>

        {data && data.total > 0 && (
          <div className="pager">
            <span className="muted small">
              Показано {page * data.size + 1}–{page * data.size + data.items.length} из {data.total} · по {data.size} на странице
            </span>
            <div className="pager-buttons">
              <button disabled={page === 0} onClick={() => update({ page: String(page - 1) }, true)}>
                ‹
              </button>
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} className={i === page ? "active" : ""} onClick={() => update({ page: i ? String(i) : null }, true)}>
                  {i + 1}
                </button>
              ))}
              <button disabled={page >= pages - 1} onClick={() => update({ page: String(page + 1) }, true)}>
                ›
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
