import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { initials } from "../labels";

export function Layout() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (!me) return null;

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
        </nav>
        <div className="topbar-right">
          {me.canCreateBugs && (
            <Link to="/bugs/new" className="btn btn-primary">
              + Новый баг
            </Link>
          )}
          <span className="topbar-notif">
            Уведомления {me.unreadNotifications > 0 && <b className="count">{me.unreadNotifications}</b>}
          </span>
          <span className="avatar">{initials(me.user.fullName)}</span>
          <span className="user-name">{me.user.fullName}</span>
          <button
            className="btn btn-link"
            title="Войти другим пользователем и вернуться на эту же страницу"
            onClick={() => {
              navigate("/login", { state: { from: location.pathname + location.search } });
              logout();
            }}
          >
            Сменить
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
