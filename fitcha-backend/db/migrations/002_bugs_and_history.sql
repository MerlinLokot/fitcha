CREATE TYPE priority          AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE bug_status        AS ENUM ('NEW', 'PLANNED', 'IN_PROGRESS', 'IN_REVIEW',
                                       'RETURNED', 'CLOSED', 'REJECTED');
CREATE TYPE rejection_reason  AS ENUM ('DUPLICATE', 'CANNOT_REPRODUCE', 'NOT_A_BUG', 'WONT_FIX');
CREATE TYPE event_type        AS ENUM ('CREATED', 'PLANNED', 'REPLANNED', 'REJECTED', 'TAKEN',
                                       'SUBMITTED', 'RETURNED', 'CLOSED', 'COMMENTED',
                                       'ATTACHMENT_ADDED');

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
  to_status     bug_status,
  details      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bugs_project_status_idx        ON bugs (project_id, status);
CREATE INDEX bugs_assignee_idx              ON bugs (assignee_id);
CREATE INDEX bugs_deadline_idx              ON bugs (deadline);
CREATE INDEX bug_events_bug_created_idx     ON bug_events (bug_id, created_at);
