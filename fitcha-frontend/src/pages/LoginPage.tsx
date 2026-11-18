/**
 * ВРЕМЕННЫЙ экран входа (неделя 1) — на месте Э-01.
 * Пользователь выбирается из списка, без пароля. Так на защите можно быстро
 * переключаться между ролями и показать, что меняются права и кнопки.
 * На неделе 2 его заменят настоящие Э-01 «Вход» и Э-02 «Регистрация».
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getDevUsers } from "../api/endpoints";
import type { DevUser } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { initials, ROLE_LABEL } from "../labels";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/bugs";

  const [users, setUsers] = useState<DevUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDevUsers()
      .then(setUsers)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function choose(id: string) {
    await login(id);
    navigate(from, { replace: true }); // АД-02: вернуть на запомненный адрес
  }

  return (
    <div className="login">
      <div className="logo logo-big">Fitcha</div>
      <div className="card login-card">
        <h1>Вход</h1>
        <p className="muted">
          Временный вход для недели 1: выберите пользователя. Регистрация и вход по паролю (Э-01, Э-02)
          появятся на неделе 2.
        </p>
        {error && <div className="banner banner-error">{error}</div>}
        <ul className="user-list">
          {users.map((u) => (
            <li key={u.id}>
              <button className="user-choice" onClick={() => choose(u.id)}>
                <span className="avatar">{initials(u.fullName)}</span>
                <span className="user-choice-text">
                  <b>{u.fullName}</b>
                  <span className="muted small">
                    {u.memberships.length === 0
                      ? "не участник ни одного ПО"
                      : u.memberships
                          .map((m) => `${m.projectName}: ${m.roles.map((r) => ROLE_LABEL[r]).join(", ")}`)
                          .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
