ALTER TABLE users ADD COLUMN password_hash text;

CREATE TABLE user_sessions (
  token_hash bytea       PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX user_sessions_expiry_idx ON user_sessions (expires_at);
CREATE INDEX user_sessions_user_idx ON user_sessions (user_id);

CREATE TABLE login_attempts (
  email_key     bytea       PRIMARY KEY CHECK (octet_length(email_key) = 32),
  window_start  timestamptz NOT NULL,
  failures      integer     NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  blocked_until timestamptz
);

CREATE INDEX login_attempts_window_idx ON login_attempts (window_start);
