CREATE TABLE bug_attachments (
  id bigserial PRIMARY KEY,
  bug_id bigint NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  name varchar(255) NOT NULL,
  mime_type text NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 10485760),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bug_attachments_bug_idx ON bug_attachments (bug_id, id);
