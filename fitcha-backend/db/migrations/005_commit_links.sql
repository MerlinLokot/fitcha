CREATE TYPE link_type AS ENUM ('COMMIT', 'MERGE_REQUEST');

CREATE TABLE commit_links (
  id         bigserial PRIMARY KEY,
  bug_id     bigint NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
  url        varchar(2000) NOT NULL CHECK (url ~* '^https?://'),
  type       link_type NOT NULL,
  label      varchar(100) NOT NULL,
  added_by   uuid NOT NULL REFERENCES users(id),
  added_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bug_id, url)
);
