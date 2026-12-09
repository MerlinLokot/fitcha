import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const { login, me, loading } = useAuth();
  const location = useLocation();
  const requested = (location.state as { from?: string } | null)?.from;
  const from = requested?.startsWith("/") && !requested.startsWith("//") && !requested.includes("\\")
    ? requested
    : "/bugs";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      await login(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось войти");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <div className="page-loading">Загрузка…</div>;
  if (me) return <Navigate to={from} replace />;
  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="logo logo-big">Fitcha</div>
        <h1>Вход</h1>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <label className="login-field">
          Email
          <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="login-field">
          Пароль
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <button className="btn btn-primary" disabled={pending}>Войти</button>
        <p className="auth-link">Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></p>
      </form>
    </main>
  );
}
