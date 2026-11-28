import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User } from '../lib/types';
import { currentUser, login as apiLogin, logout as apiLogout } from '../lib/api';

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (u: string, p: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(currentUser());
  const [loading, setLoading] = useState(false);

  useEffect(() => { setUser(currentUser()); }, []);

  const login = async (u: string, p: string) => {
    setLoading(true);
    try {
      const usr = await apiLogin(u, p);
      setUser(usr);
    } finally {
      setLoading(false);
    }
  };
  const logout = () => {
    apiLogout();
    setUser(null);
  };
  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside provider');
  return c;
}