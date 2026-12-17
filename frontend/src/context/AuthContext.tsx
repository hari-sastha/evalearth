"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, AuthResponse, UserPublic } from "@/lib/api";

interface AuthContextValue {
  user: UserPublic | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserPublic>;
  register: (payload: {
    email: string;
    password: string;
    name: string;
    role: "recruiter" | "interviewer" | "candidate";
    company_name?: string;
  }) => Promise<UserPublic>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("evalearth_token") : null;
    if (!saved) {
      setLoading(false);
      return;
    }
    setToken(saved);
    apiFetch<UserPublic>("/api/auth/me", {}, saved)
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem("evalearth_token");
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("evalearth_token", data.access_token);
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      name: string;
      role: "recruiter" | "interviewer" | "candidate";
      company_name?: string;
    }) => {
      const data = await apiFetch<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      localStorage.setItem("evalearth_token", data.access_token);
      setToken(data.access_token);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(() => {
    localStorage.removeItem("evalearth_token");
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
