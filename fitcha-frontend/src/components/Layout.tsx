import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { initials } from "../labels";
import { NotificationMenu } from "./NotificationMenu";

export function Layout() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");
  const [leaving, setLeaving] = useState(false);
  if (!me) return null;

  async function exit() {
    setLeaving(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Не удалось выйти");
    } finally {
      setLeaving(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <Link to="/bugs" className="logo">
          Fitcha
        </Link>
        <nav className="topnav">
          <NavLink to="/bugs" end={false}>
            Баги
          </NavLink>
          <NavLink to="/projects">ПО и релизы</NavLink>
        </nav>
        <div className="topbar-right">
          {me.canCreateBugs && (
            <Link to="/bugs/new" className="btn btn-primary">
              + Новый баг
            </Link>
          )}
          <NotificationMenu key={me.user.id} initialUnread={me.unreadNotifications} />
          <span className="avatar">{initials(me.user.fullName)}</span>
          <span className="user-name">{me.user.fullName}</span>
          <button
            className="btn btn-link"
            onClick={exit}
            disabled={leaving}
          >
            Выйти
          </button>
        </div>
      </header>
      <main className="content">
        {logoutError && <div className="banner banner-error" role="alert">{logoutError}</div>}
        <Outlet />
      </main>
    </>
  );
}
