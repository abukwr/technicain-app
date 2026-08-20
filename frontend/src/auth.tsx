import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiJson, getToken, setToken } from "@/src/api";

export type User = {
  id: string;
  username: string;
  name: string;
  role: "master" | "technician";
  is_active: boolean;
};

type AuthState = {
  user: User | null;
  token: string;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    const t = await getToken();
    if (!t) {
      setLoading(false);
      return;
    }
    setTokenState(t);
    try {
      const me = await apiJson<User>("/auth/me");
      setUser(me);
    } catch {
      await setToken(null);
      setTokenState("");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = useCallback(async (username: string, password: string) => {
    const data = await apiJson<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    await setToken(data.access_token);
    setTokenState(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await setToken(null);
    setTokenState("");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
