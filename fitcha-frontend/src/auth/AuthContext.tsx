/**
 * Текущий пользователь для всего приложения.
 *
 * Context (контекст) — способ передать данные сразу всем компонентам,
 * не пробрасывая их через props на каждом уровне. Любой компонент получает
 * пользователя через useAuth().
 *
 * Неделя 1: вход — выбор пользователя из списка (id хранится в localStorage).
 * Неделя 2: здесь появятся login(email, password) и токен (UC-02, АД-02).
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getMe } from "../api/endpoints";
import { ApiError, getUserId, setUserId } from "../api/client";
import type { Me } from "../api/types";

type AuthState = {
  me: Me | null;
  loading: boolean;
  login: (userId: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getUserId()) {
      setMe(null);
      return;
    }
    try {
      setMe(await getMe());
    } catch (e) {
      // Пользователь не найден (например, после db:reset) — выходим
      if (e instanceof ApiError && e.status === 401) setUserId(null);
      setMe(null);
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const login = async (userId: string) => {
    setUserId(userId);
    await refresh();
  };

  const logout = () => {
    setUserId(null);
    setMe(null);
  };

  return (
    <AuthContext.Provider value={{ me, loading, login, logout, refresh }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth нужно вызывать внутри <AuthProvider>");
  return ctx;
}
