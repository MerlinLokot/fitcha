CREATE TABLE bug_comments (
  id         bigserial PRIMARY KEY,
  bug_id     bigint NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id),
  text       text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);

CREATE INDEX bug_comments_bug_created_idx ON bug_comments (bug_id, created_at, id);
