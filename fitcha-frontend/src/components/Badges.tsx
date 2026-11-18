/** Компоненты из библиотеки макетов: чип статуса и приоритет с цветной точкой. */
import type { BugStatus, Priority } from "../api/types";
import { PRIORITY_LABEL, STATUS_LABEL } from "../labels";

export function StatusBadge({ status }: { status: BugStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function PriorityLabel({ priority }: { priority: Priority }) {
  return (
    <span className="priority">
      <i className={`dot dot-${priority}`} />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
