"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as api from "./api";
import type { User, UserRole } from "./types";

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  signup: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role: UserRole;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

const STORAGE_KEY = "rentalescrow.session";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    loading: true,
  });

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      setState((prev) => ({ ...prev, loading: false }));
      return;
    }

    try {
      const { token } = JSON.parse(stored) as { token: string };

      api
        .getCurrentUser(token)
        .then(({ user }) => {
          setState({ user, token, loading: false });
        })
        .catch(() => {
          window.localStorage.removeItem(STORAGE_KEY);
          setState({ user: null, token: null, loading: false });
        });
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
      setState({ user: null, token: null, loading: false });
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user, session } = await api.login({ email, password });
    const token = session.access_token;

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ token }));
    setState({ user, token, loading: false });
  }, []);

  const signup = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      role: UserRole;
    }) => {
      await api.signup(input);
      await login(input.email, input.password);
    },
    [login],
  );

  const logout = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState({ user: null, token: null, loading: false });
  }, []);

  const value = useMemo(
    () => ({ ...state, login, signup, logout }),
    [state, login, signup, logout],
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
}
