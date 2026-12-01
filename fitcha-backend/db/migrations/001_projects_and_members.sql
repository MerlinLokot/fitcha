CREATE TYPE role              AS ENUM ('MANAGER', 'DEVELOPER', 'TESTER');
CREATE TYPE project_status    AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE release_status    AS ENUM ('PLANNED', 'RELEASED');

CREATE TABLE users (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name     varchar(100) NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  email         varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  created_at    timestamptz  NOT NULL DEFAULT now()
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
