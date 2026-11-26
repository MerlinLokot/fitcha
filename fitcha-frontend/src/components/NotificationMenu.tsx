import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getNotifications, readAllNotifications, readNotification } from "../api/endpoints";
import type { NotificationEntry } from "../api/types";
import { formatDateTime } from "../labels";

export function NotificationMenu({ initialUnread }: { initialUnread: number }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof getNotifications>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const next = await getNotifications();
      if (current === request.current) {
        setData(next);
        setError("");
      }
    } catch (failure) {
      if (current === request.current) setError(failure instanceof Error ? failure.message : "Не удалось загрузить уведомления");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => { window.clearInterval(interval); request.current++; };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function mark(item?: NotificationEntry) {
    setBusy(true);
    setError("");
    try {
      if (!item) await readAllNotifications();
      else if (!item.read) await readNotification(item.id);
      if (item?.bugId) {
        setOpen(false);
        navigate(`/bugs/${item.bugId}`);
      } else if (item?.projectId) {
        setOpen(false);
        navigate(`/bugs?projectId=${encodeURIComponent(item.projectId)}`);
      }
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось отметить уведомление");
    } finally {
      setBusy(false);
    }
  }

  const unread = data?.unread ?? initialUnread;
  return (
    <div className="notification-menu" ref={root}>
      <button type="button" ref={trigger} className={`topbar-notif ${open ? "is-open" : ""}`}
        aria-expanded={open} aria-controls="notifications-panel" onClick={() => {
          setOpen(!open);
          if (!open) void refresh();
        }}>
        Уведомления {unread > 0 && <b className="count">{unread}</b>}
      </button>
      {open && (
        <section className="notification-panel card" id="notifications-panel" aria-label="Уведомления">
          <header>
            <strong>Уведомления</strong>
            <button type="button" className="btn btn-link" disabled={busy || unread === 0} onClick={() => void mark()}>
              Отметить все прочитанными
            </button>
          </header>
          {error && <p className="notification-message" role="alert">{error}</p>}
          {!data && !error && <p className="notification-message">Загрузка…</p>}
          {data?.items.length === 0 && <p className="notification-message">Новых уведомлений нет</p>}
          {!!data?.items.length && (
            <>
              <ul>
                {data.items.map((item) => (
                  <li key={item.id}>
                    <button type="button" className={`notification-item ${item.read ? "" : "unread"}`}
                      disabled={busy} onClick={() => void mark(item)}>
                      <span>{item.text}</span>
                      <small>{formatDateTime(item.createdAt)}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <footer>Показаны последние 20 уведомлений</footer>
            </>
          )}
        </section>
      )}
    </div>
  );
}
