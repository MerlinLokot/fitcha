CREATE TYPE notification_type AS ENUM ('BUG_CREATED', 'BUG_ASSIGNED', 'BUG_UNASSIGNED',
                                       'PLAN_CHANGED', 'BUG_REJECTED', 'BUG_SUBMITTED',
                                       'BUG_RETURNED', 'BUG_CLOSED', 'DEADLINE_OVERDUE',
                                       'COMMENT_ADDED', 'MEMBER_ADDED');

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

CREATE INDEX notifications_recipient_idx    ON notifications (recipient_id, read, created_at);
