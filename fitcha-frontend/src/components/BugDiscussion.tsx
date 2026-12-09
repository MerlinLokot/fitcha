import { useEffect, useState } from "react";
import { addComment, getComments } from "../api/endpoints";
import type { BugComment, BugDetails, BugEvent } from "../api/types";
import { formatDateTime } from "../labels";
import { StatusBadge } from "./Badges";

export function BugDiscussion({ bug, history, historyError }: {
  bug: BugDetails; history: BugEvent[]; historyError: string;
}) {
  const [tab, setTab] = useState<"comments" | "history">(bug.closedAt ? "history" : "comments");
  const [comments, setComments] = useState<BugComment[]>();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const writable = bug.project.status === "ACTIVE";

  useEffect(() => {
    let active = true;
    getComments(bug.id).then((items) => {
      if (active) setComments(items);
    }, (failure: Error) => {
      if (active) setError(failure.message);
    });
    return () => { active = false; };
  }, [bug.id]);

  async function send() {
    setBusy(true);
    setError("");
    try {
      const comment = await addComment(bug.id, text.trim());
      setComments((items) => [...(items ?? []), comment]);
      setText("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось отправить комментарий");
    } finally { setBusy(false); }
  }

  return <section className="card">
    <div className="tabs-line" aria-label="Обсуждение бага">
      <button type="button" className={tab === "comments" ? "active" : ""} aria-pressed={tab === "comments"}
        onClick={() => setTab("comments")}>Комментарии {comments ? `(${comments.length})` : ""}</button>
      <button type="button" className={tab === "history" ? "active" : ""} aria-pressed={tab === "history"}
        onClick={() => setTab("history")}>История ({history.length})</button>
    </div>
    <div className="section">
      {tab === "history" ? <>
        {historyError && <p className="field-error" role="alert">{historyError}</p>}
        <ul className="history">
          {history.map((event) => <li key={event.id}>
            <span className="muted small">{formatDateTime(event.createdAt)}</span>
            <div>
              <b>{event.authorName}</b> {event.summary}
              {event.details && <div className="history-details">{event.details}</div>}
              {event.toStatus && <StatusBadge status={event.toStatus} />}
            </div>
          </li>)}
        </ul>
      </> : <>
        {error && <p className="field-error" role="alert">{error}</p>}
        {!comments && !error && <p className="muted">Загрузка комментариев…</p>}
        {comments?.length === 0 && <p className="muted">Комментариев пока нет</p>}
        {comments?.map((comment) => <article className="bug-comment" key={comment.id}>
          <b>{comment.authorName}</b> <span className="muted small">{formatDateTime(comment.createdAt)}</span>
          <div className="pre">{comment.text}</div>
        </article>)}
        {writable ? <form className="bug-comment-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea aria-label="Комментарий" rows={2} placeholder="Написать комментарий…" value={text}
            onChange={(e) => setText(e.target.value)} maxLength={2000} />
          <button className="btn btn-secondary" disabled={!comments || !text.trim() || busy}>Отправить</button>
        </form> : <p className="muted">ПО в архиве — только чтение</p>}
      </>}
    </div>
  </section>;
}
