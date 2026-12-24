import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, type AuthUser, type CartView, type UserProfile } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  cart: CartView | null;
  loading: boolean;
  refreshMe: () => Promise<void>;
  refreshCart: () => Promise<void>;
  setCart: React.Dispatch<React.SetStateAction<CartView | null>>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCart = useCallback(async () => {
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart');
      setCart(res.cart);
    } catch {
      setCart(null);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUser; profile: UserProfile }>('/api/me/profile');
      setUser(res.user);
      setProfile(res.profile);
      await refreshCart();
    } catch {
      setUser(null);
      setProfile(null);
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    sessionStorage.removeItem('twiggy_genie_session');
    setUser(null);
    setProfile(null);
    setCart(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, profile, cart, loading, refreshMe, refreshCart, setCart, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
