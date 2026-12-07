ALTER TABLE notifications ADD COLUMN reminder_date date;
CREATE UNIQUE INDEX notifications_daily_reminder
  ON notifications (bug_id, recipient_id, reminder_date) WHERE reminder_date IS NOT NULL;
