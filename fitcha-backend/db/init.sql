-- =============================================================================
-- init.sql — схема БД БагТрека (неделя 1).
-- Источник: МПП (часть 1 — сущности и перечисления) и словарь данных.
-- Каждая таблица помечена классом МПП, из которого она получена.
-- Применяется командой npm run db:init (база создаётся с нуля).
-- =============================================================================

-- ---------- Перечисления МПП -> типы ENUM PostgreSQL ----------
CREATE TYPE role              AS ENUM ('MANAGER', 'DEVELOPER', 'TESTER');
CREATE TYPE project_status    AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE release_status    AS ENUM ('PLANNED', 'RELEASED');
-- Порядок значений важен: ORDER BY priority даёт «Критический» первым.
CREATE TYPE priority          AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE bug_status        AS ENUM ('NEW', 'PLANNED', 'IN_PROGRESS', 'IN_REVIEW',
                                       'RETURNED', 'CLOSED', 'REJECTED');
CREATE TYPE rejection_reason  AS ENUM ('DUPLICATE', 'CANNOT_REPRODUCE', 'NOT_A_BUG', 'WONT_FIX');
CREATE TYPE event_type        AS ENUM ('CREATED', 'PLANNED', 'REPLANNED', 'REJECTED', 'TAKEN',
                                       'SUBMITTED', 'RETURNED', 'CLOSED', 'COMMENTED',
                                       'ATTACHMENT_ADDED');
CREATE TYPE notification_type AS ENUM ('BUG_CREATED', 'BUG_ASSIGNED', 'BUG_UNASSIGNED',
                                       'PLAN_CHANGED', 'BUG_REJECTED', 'BUG_SUBMITTED',
                                       'BUG_RETURNED', 'BUG_CLOSED', 'DEADLINE_OVERDUE',
                                       'COMMENT_ADDED', 'MEMBER_ADDED');

-- ---------- User ----------
CREATE TABLE users (
  id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name   varchar(100) NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  email       varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),   -- BR-23
  created_at  timestamptz  NOT NULL DEFAULT now()
  -- password_hash появится в миграции 002 вместе с настоящим входом (UC-01, UC-02)
);

-- ---------- Project ----------
CREATE TABLE projects (
  id              uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  name            varchar(100)   NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  description     text           CHECK (char_length(description) <= 1000),
  repository_url  varchar(500)   CHECK (repository_url ~ '^https?://'),
  status          project_status NOT NULL DEFAULT 'ACTIVE',
  created_at      timestamptz    NOT NULL DEFAULT now()
);

-- ---------- ProjectMember (класс-ассоциация User <-> Project) ----------
CREATE TABLE project_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users(id),
  added_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)                       -- пара уникальна
);

-- ProjectMember.roles: Set<Role> -> отдельная таблица (BR-01: роль действует в рамках ПО)
CREATE TABLE project_member_roles (
  member_id  uuid NOT NULL REFERENCES project_members(id) ON DELETE CASCADE,
  role       role NOT NULL,
  PRIMARY KEY (member_id, role)                      -- Set: роль не повторяется
);

-- ---------- Release ----------
CREATE TABLE releases (
  id            uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid           NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version       varchar(20)    NOT NULL CHECK (char_length(version) BETWEEN 1 AND 20),
  planned_date  date,
  status        release_status NOT NULL DEFAULT 'PLANNED',
  UNIQUE (project_id, version)                       -- BR-20
);

-- ---------- Bug ----------
CREATE TABLE bugs (
  id                   bigserial    PRIMARY KEY,     -- BR-19: номер BUG-{id}
  project_id           uuid         NOT NULL REFERENCES projects(id),
  title                varchar(150) NOT NULL CHECK (char_length(title) BETWEEN 5 AND 150),
  description          text         CHECK (char_length(description) <= 5000),
  steps_to_reproduce   text         NOT NULL CHECK (char_length(steps_to_reproduce) BETWEEN 1 AND 5000),
  expected_result      text         NOT NULL CHECK (char_length(expected_result) BETWEEN 1 AND 2000),
  actual_result        text         NOT NULL CHECK (char_length(actual_result) BETWEEN 1 AND 2000),
  environment          varchar(255),
  priority             priority     NOT NULL DEFAULT 'MEDIUM',     -- BR-06
  status               bug_status   NOT NULL DEFAULT 'NEW',
  author_id            uuid         NOT NULL REFERENCES users(id),
  assignee_id          uuid         REFERENCES users(id),
  deadline             date,
  planning_basis       text         CHECK (char_length(planning_basis) BETWEEN 10 AND 1000),
  found_in_release_id  uuid         REFERENCES releases(id),
  fixed_in_release_id  uuid         REFERENCES releases(id),
  rejection_reason     rejection_reason,
  duplicate_of_id      bigint       REFERENCES bugs(id),
  return_count         int          NOT NULL DEFAULT 0 CHECK (return_count >= 0),
  version              int          NOT NULL DEFAULT 0,   -- оптимистическая блокировка (409)
  created_at           timestamptz  NOT NULL DEFAULT now(),
  updated_at           timestamptz  NOT NULL DEFAULT now(),
  closed_at            timestamptz,

  -- Правила из словаря данных, которые база проверяет сама:
  -- с «Запланирован» у бага есть ответственный и дедлайн
  CONSTRAINT bug_planned_has_assignee CHECK
    (status IN ('NEW', 'REJECTED') OR (assignee_id IS NOT NULL AND deadline IS NOT NULL)),
  -- в «Отклонён» обязательна причина
  CONSTRAINT bug_rejected_has_reason CHECK
    (status <> 'REJECTED' OR rejection_reason IS NOT NULL),
  -- с «На проверке» обязателен релиз исправления
  CONSTRAINT bug_review_has_fix_release CHECK
    (status NOT IN ('IN_REVIEW', 'CLOSED') OR fixed_in_release_id IS NOT NULL),
  -- BR-25: дубликат только при причине DUPLICATE и не сам на себя
  CONSTRAINT bug_duplicate_rule CHECK
    (duplicate_of_id IS NULL OR (rejection_reason = 'DUPLICATE' AND duplicate_of_id <> id))
);

-- ---------- BugEvent (наследник BugActivity) — запись истории, BR-21 ----------
CREATE TABLE bug_events (
  id           bigserial   PRIMARY KEY,
  bug_id       bigint      NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,  -- композиция
  author_id    uuid        NOT NULL REFERENCES users(id),
  type         event_type  NOT NULL,
  from_status  bug_status,
  to_status    bug_status,
  details      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------- Notification ----------
CREATE TABLE notifications (
  id            bigserial         PRIMARY KEY,
  recipient_id  uuid              NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          notification_type NOT NULL,
  text          varchar(500)      NOT NULL,
  bug_id        bigint            REFERENCES bugs(id) ON DELETE CASCADE,   -- about 0..1
  project_id    uuid              REFERENCES projects(id) ON DELETE CASCADE,
  read          boolean           NOT NULL DEFAULT false,
  created_at    timestamptz       NOT NULL DEFAULT now()
);

-- ---------- Индексы из раздела «Словарь данных» ----------
CREATE INDEX bugs_project_status_idx        ON bugs (project_id, status);
CREATE INDEX bugs_assignee_idx              ON bugs (assignee_id);
CREATE INDEX bugs_deadline_idx              ON bugs (deadline);
CREATE INDEX bug_events_bug_created_idx     ON bug_events (bug_id, created_at);
CREATE INDEX notifications_recipient_idx    ON notifications (recipient_id, read, created_at);
