import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getMe, signIn, signOut, signUp } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { Me, Registration } from "../api/types";

type AuthState = {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: Registration) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const user = await getMe();
      if (current === request.current) setMe(user);
    } catch (e) {
      if (current === request.current && e instanceof ApiError && e.status === 401) setMe(null);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadSignedInProfile = async () => {
    const current = ++request.current;
    const user = await getMe();
    if (current === request.current) setMe(user);
  };

  const login = async (email: string, password: string) => {
    await signIn(email, password);
    await loadSignedInProfile();
  };

  const register = async (input: Registration) => {
    await signUp(input);
    await loadSignedInProfile();
  };

  const logout = async () => {
    await signOut();
    request.current++;
    setMe(null);
  };

  return (
    <AuthContext.Provider value={{ me, loading, login, register, logout, refresh }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth нужно вызывать внутри <AuthProvider>");
  return ctx;
}
