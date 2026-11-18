/**
 * Э-05 «Новый баг» и Э-05.1 «Ошибки валидации» — UC-07, АД-07, СД-1.
 *
 * Поля проверяет сервер (BugDraft) — единственный источник правил.
 * Если он ответил 400, форма показывает баннер с числом ошибок и тексты под полями (Э-05.1),
 * а введённые данные остаются на месте (заметка к АД-07).
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { createBug, getProject } from "../api/endpoints";
import type { NewBug, Priority, Release } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PRIORITIES, PRIORITY_LABEL } from "../labels";

const EMPTY: NewBug = {
  projectId: "",
  title: "",
  description: "",
  stepsToReproduce: "",
  expectedResult: "",
  actualResult: "",
  environment: "",
  priority: "MEDIUM", // BR-06
  foundInReleaseId: "",
};

export function NewBugPage() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();

  // АД-07: «в списке ПО — только активные ПО, где пользователь тестировщик»
  const projects = (me?.projects ?? []).filter((p) => p.status === "ACTIVE" && p.myRoles.includes("TESTER"));

  const [form, setForm] = useState<NewBug>({ ...EMPTY, projectId: projects.length === 1 ? projects[0].id : "" });
  const [releases, setReleases] = useState<Release[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Релизы выбранного ПО для поля «Найден в релизе»
  useEffect(() => {
    setReleases([]);
    if (!form.projectId) return;
    getProject(form.projectId)
      .then((p) => setReleases(p.releases))
      .catch(() => setReleases([]));
  }, [form.projectId]);

  /** Изменение поля: значение в форму, ошибку под этим полем убираем */
  function set<K extends keyof NewBug>(key: K, value: NewBug[K]) {
    setForm((f) => ({ ...f, [key]: value, ...(key === "projectId" ? { foundInReleaseId: "" } : {}) }));
    setFieldErrors(({ [key]: _removed, ...rest }) => rest);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const bug = await createBug(form); // СД-1: создатьБаг(поля)
      await refresh(); // обновить счётчики в шапке
      navigate("/bugs", { state: { created: bug.key } }); // СД-1: 201 → пока в список (карточка Э-06 отключена)
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        // Э-05.1: баннер с числом ошибок и тексты под полями
        setFieldErrors(err.fields);
        setBanner(`Баг не создан. ${err.message}`);
      } else {
        // 403: «Нет прав на создание бага» — данные остаются в форме
        setBanner((err as Error).message);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }

  if (projects.length === 0) {
    return (
      <div className="empty-state card">
        <h2>Нет ПО, где вы тестировщик</h2>
        <p className="muted">Баг создаёт участник с ролью «Тестировщик» в активном ПО (BR-04).</p>
        <Link to="/bugs">Вернуться к списку</Link>
      </div>
    );
  }

  const err = (name: string) => fieldErrors[name] && <div className="field-error">{fieldErrors[name]}</div>;
  const cls = (name: string) => (fieldErrors[name] ? "invalid" : "");

  return (
    <div className="narrow">
      <div className="breadcrumbs">
        <Link to="/bugs">Баги</Link> / Новый баг
      </div>
      <h1>Новый баг</h1>

      <form className="card form" onSubmit={onSubmit} noValidate>
        {banner && <div className="banner banner-error">{banner}</div>}

        <div className="grid-3">
          <div>
            <label className="field-label">ПО *</label>
            <select className={cls("projectId")} value={form.projectId} onChange={(e) => set("projectId", e.target.value)}>
              <option value="">Выберите ПО</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {err("projectId")}
          </div>
          <div>
            <label className="field-label">Найден в релизе</label>
            <select
              className={cls("foundInReleaseId")}
              value={form.foundInReleaseId}
              disabled={!form.projectId}
              onChange={(e) => set("foundInReleaseId", e.target.value)}
            >
              <option value="">Не указан</option>
              {releases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.version}
                </option>
              ))}
            </select>
            {err("foundInReleaseId")}
          </div>
          <div>
            <label className="field-label">Приоритет *</label>
            <div className="segmented" role="radiogroup">
              {PRIORITIES.map((p: Priority) => (
                <button
                  type="button"
                  key={p}
                  role="radio"
                  aria-checked={form.priority === p}
                  className={form.priority === p ? "active" : ""}
                  onClick={() => set("priority", p)}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="field-label">Название *</label>
        <input
          className={cls("title")}
          placeholder="Коротко: что не работает"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
        />
        {err("title")}

        <label className="field-label">Описание</label>
        <textarea rows={3} className={cls("description")} value={form.description} onChange={(e) => set("description", e.target.value)} />
        {err("description")}

        <label className="field-label">Шаги воспроизведения *</label>
        <textarea
          rows={4}
          className={cls("stepsToReproduce")}
          placeholder={"1. …\n2. …"}
          value={form.stepsToReproduce}
          onChange={(e) => set("stepsToReproduce", e.target.value)}
        />
        {err("stepsToReproduce")}

        <div className="grid-2">
          <div>
            <label className="field-label">Ожидаемый результат *</label>
            <textarea
              rows={3}
              className={cls("expectedResult")}
              placeholder="Что должно было произойти"
              value={form.expectedResult}
              onChange={(e) => set("expectedResult", e.target.value)}
            />
            {err("expectedResult")}
          </div>
          <div>
            <label className="field-label">Фактический результат *</label>
            <textarea
              rows={3}
              className={cls("actualResult")}
              placeholder="Что произошло на самом деле"
              value={form.actualResult}
              onChange={(e) => set("actualResult", e.target.value)}
            />
            {err("actualResult")}
          </div>
        </div>

        <label className="field-label">Окружение</label>
        <input
          className={cls("environment")}
          placeholder="Например: Windows 11, Chrome 129"
          value={form.environment}
          onChange={(e) => set("environment", e.target.value)}
        />
        {err("environment")}

        <label className="field-label">Логи и скриншоты</label>
        <div className="dropzone dropzone-disabled">
          Прикрепление файлов (UC-08) появится на неделе 3
          <div className="muted small">PNG, JPG, GIF, WEBP, TXT, LOG, JSON, PDF, ZIP · до 10 МБ на файл · не более 10 файлов</div>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Создание…" : "Создать баг"}
          </button>
          <Link to="/bugs" className="btn btn-secondary">
            Отмена
          </Link>
          <span className="muted small push-right">* — обязательные поля</span>
        </div>
      </form>
    </div>
  );
}
