CREATE TYPE role              AS ENUM ('MANAGER', 'DEVELOPER', 'TESTER');
CREATE TYPE project_status    AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE release_status    AS ENUM ('PLANNED', 'RELEASED');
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

CREATE TABLE users (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name     varchar(100) NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  email         varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text,
  created_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  token_hash bytea       PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE TABLE login_attempts (
  email_key     bytea       PRIMARY KEY CHECK (octet_length(email_key) = 32),
  window_start  timestamptz NOT NULL,
  failures      integer     NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  blocked_until timestamptz
);

CREATE TABLE projects (
  id              uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  name            varchar(100)   NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  description     text           CHECK (char_length(description) <= 1000),
  repository_url  varchar(500)   CHECK (repository_url ~ '^https?://'),
  status          project_status NOT NULL DEFAULT 'ACTIVE',
  created_at      timestamptz    NOT NULL DEFAULT now()
);

CREATE TABLE project_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users(id),
  added_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);

CREATE TABLE project_member_roles (
  member_id  uuid NOT NULL REFERENCES project_members(id) ON DELETE CASCADE,
  role       role NOT NULL,
  PRIMARY KEY (member_id, role)
);

CREATE TABLE releases (
  id            uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid           NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version       varchar(20)    NOT NULL CHECK (char_length(version) BETWEEN 1 AND 20),
  planned_date  date,
  status        release_status NOT NULL DEFAULT 'PLANNED',
  UNIQUE (project_id, version)
);

CREATE TABLE bugs (
  id                   bigserial    PRIMARY KEY,
  project_id           uuid         NOT NULL REFERENCES projects(id),
  title                varchar(150) NOT NULL CHECK (char_length(title) BETWEEN 5 AND 150),
  description          text         CHECK (char_length(description) <= 5000),
  steps_to_reproduce   text         NOT NULL CHECK (char_length(steps_to_reproduce) BETWEEN 1 AND 5000),
  expected_result      text         NOT NULL CHECK (char_length(expected_result) BETWEEN 1 AND 2000),
  actual_result        text         NOT NULL CHECK (char_length(actual_result) BETWEEN 1 AND 2000),
  environment          varchar(255),
  priority             priority     NOT NULL DEFAULT 'MEDIUM',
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
  version              int          NOT NULL DEFAULT 0,
  created_at           timestamptz  NOT NULL DEFAULT now(),
  updated_at           timestamptz  NOT NULL DEFAULT now(),
  closed_at            timestamptz,

  CONSTRAINT bug_planned_has_assignee CHECK
    (status IN ('NEW', 'REJECTED') OR (assignee_id IS NOT NULL AND deadline IS NOT NULL)),
  CONSTRAINT bug_rejected_has_reason CHECK
    (status <> 'REJECTED' OR rejection_reason IS NOT NULL),
  CONSTRAINT bug_review_has_fix_release CHECK
    (status NOT IN ('IN_REVIEW', 'CLOSED') OR fixed_in_release_id IS NOT NULL),
  CONSTRAINT bug_duplicate_rule CHECK
    (duplicate_of_id IS NULL OR (rejection_reason = 'DUPLICATE' AND duplicate_of_id <> id))
);

CREATE TABLE bug_events (
  id           bigserial   PRIMARY KEY,
  bug_id       bigint      NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
  author_id    uuid        NOT NULL REFERENCES users(id),
  type         event_type  NOT NULL,
  from_status  bug_status,
  to_status    bug_status,
  details      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id            bigserial         PRIMARY KEY,
  recipient_id  uuid              NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          notification_type NOT NULL,
  text          varchar(500)      NOT NULL,
  bug_id        bigint            REFERENCES bugs(id) ON DELETE CASCADE,
  project_id    uuid              REFERENCES projects(id) ON DELETE CASCADE,
  read          boolean           NOT NULL DEFAULT false,
  created_at    timestamptz       NOT NULL DEFAULT now()
);

CREATE INDEX bugs_project_status_idx        ON bugs (project_id, status);
CREATE INDEX bugs_assignee_idx              ON bugs (assignee_id);
CREATE INDEX bugs_deadline_idx              ON bugs (deadline);
CREATE INDEX bug_events_bug_created_idx     ON bug_events (bug_id, created_at);
CREATE INDEX notifications_recipient_idx    ON notifications (recipient_id, read, created_at);
CREATE INDEX user_sessions_expiry_idx      ON user_sessions (expires_at);
CREATE INDEX user_sessions_user_idx        ON user_sessions (user_id);
CREATE INDEX login_attempts_window_idx     ON login_attempts (window_start);
