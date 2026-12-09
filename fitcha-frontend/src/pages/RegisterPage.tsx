import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { ApiError } from "../api/client";
import type { Registration } from "../api/types";
import { useAuth } from "../auth/AuthContext";

const fields = [
  { name: "fullName", label: "ФИО", type: "text", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Пароль", type: "password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Повторите пароль", type: "password", autoComplete: "new-password" },
] as const;

export function RegisterPage() {
  const { register, me, loading } = useAuth();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget)) as Registration;
    setErrors({});
    setMessage("");
    setPending(true);
    try {
      await register(input);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) setErrors(error.fields);
      else setMessage(error instanceof Error ? error.message : "Не удалось зарегистрироваться");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <div className="page-loading">Загрузка…</div>;
  if (me) return <Navigate to="/bugs" replace />;
  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit} noValidate>
        <div className="logo logo-big">Fitcha</div>
        <h1>Регистрация</h1>
        {message && <div className="banner banner-error" role="alert">{message}</div>}
        {fields.map(({ name, label, type, autoComplete }) => (
          <label className="login-field" key={name}>
            {label} *
            <input name={name} type={type} autoComplete={autoComplete} aria-invalid={Boolean(errors[name])}
              aria-describedby={errors[name] ? `register-error-${name}` : undefined} required />
            {errors[name] && <span className="field-error" id={`register-error-${name}`}>{errors[name]}</span>}
          </label>
        ))}
        <button className="btn btn-primary" disabled={pending}>Зарегистрироваться</button>
        <p className="auth-link">Уже есть аккаунт? <Link to="/login">Войти</Link></p>
      </form>
    </main>
  );
}
