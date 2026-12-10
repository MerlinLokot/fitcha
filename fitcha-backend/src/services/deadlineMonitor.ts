import { database } from "../db/database.js";
import { TIMEZONE, today } from "./clock.js";

const hour = new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hourCycle: "h23" });

export class DeadlineMonitor {
  private completedDay = "";
  private running = false;
  private timer?: ReturnType<typeof setInterval>;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), 60_000).unref();
    void this.tick();
  }

  private async tick(): Promise<void> {
    const now = new Date();
    const day = today(now);
    if (this.running || day === this.completedDay || Number(hour.format(now)) < 9) return;
    this.running = true;
    try {
      await this.notifyOverdue(day);
      this.completedDay = day;
    } catch (error) {
      console.error("Не удалось проверить дедлайны", error);
    } finally {
      this.running = false;
    }
  }

  async notifyOverdue(day: string) {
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
}
