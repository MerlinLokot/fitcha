import { database } from "../db/database.js";
import { TIMEZONE, today } from "./clock.js";

const hour = new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hourCycle: "h23" });

export async function notifyOverdue(day: string) {
  await database.query(`
    INSERT INTO notifications (bug_id, project_id, recipient_id, type, text, reminder_date)
    SELECT DISTINCT b.id, b.project_id, m.user_id, 'DEADLINE_OVERDUE'::notification_type,
      'Просрочен срок исправления BUG-' || b.id || ' «' || b.title || '»', $1::date
    FROM bugs b
    JOIN projects p ON p.id = b.project_id AND p.status = 'ACTIVE'
    JOIN project_members m ON m.project_id = b.project_id
    JOIN project_member_roles r ON r.member_id = m.id
    WHERE b.deadline < $1::date AND b.status IN ('PLANNED', 'IN_PROGRESS', 'RETURNED')
      AND (m.user_id = b.assignee_id OR r.role = 'MANAGER')
    ON CONFLICT DO NOTHING
  `, [day]);
}

export function startDeadlineMonitor() {
  let completedDay = "";
  let running = false;
  async function tick() {
    const now = new Date();
    const day = today(now);
    if (running || day === completedDay || Number(hour.format(now)) < 9) return;
    running = true;
    try {
      await notifyOverdue(day);
      completedDay = day;
    } catch (error) {
      console.error("Не удалось проверить дедлайны", error);
    } finally {
      running = false;
    }
  }
  void tick();
  setInterval(tick, 60_000).unref();
}
