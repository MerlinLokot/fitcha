/**
 * АД-02, первый шаг: «Сессии нет: запомнить адрес, перенаправить на вход».
 * После входа LoginPage возвращает пользователя на запомненный адрес.
 */
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loading">Загрузка…</div>;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}
