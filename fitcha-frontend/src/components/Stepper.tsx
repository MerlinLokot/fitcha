/**
 * Шкала жизненного цикла в карточке бага (Э-06…Э-11):
 * Новый → Запланирован → В работе → На проверке → Закрыт.
 * «На доработке» показывается на месте шага «В работе», «Отклонён» — отдельной плашкой.
 */
import type { BugStatus } from "../api/types";

const STEPS: { label: string; statuses: BugStatus[] }[] = [
  { label: "Новый", statuses: ["NEW"] },
  { label: "Запланирован", statuses: ["PLANNED"] },
  { label: "В работе", statuses: ["IN_PROGRESS", "RETURNED"] },
  { label: "На проверке", statuses: ["IN_REVIEW"] },
  { label: "Закрыт", statuses: ["CLOSED"] },
];

export function Stepper({ status }: { status: BugStatus }) {
  if (status === "REJECTED") {
    return <div className="stepper stepper-rejected">Баг отклонён — конечный статус, доступны только комментарии</div>;
  }
  const current = STEPS.findIndex((s) => s.statuses.includes(status));
  return (
    <ol className="stepper">
      {STEPS.map((s, i) => (
        <li key={s.label} className={i < current ? "done" : i === current ? "current" : ""}>
          <span className="step-num">{i < current ? "✓" : i + 1}</span>
          <span>{i === 2 && status === "RETURNED" ? "На доработке" : s.label}</span>
        </li>
      ))}
    </ol>
  );
}
