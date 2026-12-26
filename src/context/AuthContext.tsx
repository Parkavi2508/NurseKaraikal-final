import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AuthUser } from '../types/clinical';
import { supabaseClient, getAccessToken } from '../utils/supabaseClient';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  refreshAuth: (overrideToken?: string) => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const reqIdRef = useRef<number>(0);

  const refreshAuth = useCallback(async (overrideToken?: string): Promise<AuthUser | null> => {
    const reqId = ++reqIdRef.current;
    try {
      const token = overrideToken ?? (await getAccessToken());
      if (!token) {
        if (reqId === reqIdRef.current) {
          setUser(null);
          setLoading(false);
        }
        return null;
      }

      const res = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      if (!res.ok) {
        // Fail closed on 401/403/503 or any server error
        if (reqId === reqIdRef.current) {
          setUser(null);
          setLoading(false);
        }
        return null;
      }

      const json = await res.json().catch(() => null);
      if (!json?.success || !json?.user?.id) {
        if (reqId === reqIdRef.current) {
          setUser(null);
          setLoading(false);
        }
        return null;
      }

      const verifiedUser: AuthUser = {
        id: String(json.user.id),
        email: typeof json.user.email === 'string' ? json.user.email : null,
        // Never trust client storage or user_metadata: strictly use server-verified boolean
        isAdmin: json.user.isAdmin === true,
      };

      if (reqId === reqIdRef.current) {
        setUser(verifiedUser);
        setLoading(false);
      }
      return verifiedUser;
    } catch {
      if (reqId === reqIdRef.current) {
        setUser(null);
        setLoading(false);
      }
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    reqIdRef.current += 1;
    try {
      if (supabaseClient) {
        await supabaseClient.auth.signOut();
      }
    } finally {
      setUser(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    refreshAuth();

    const subscription = supabaseClient?.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.access_token) {
        reqIdRef.current += 1;
        setUser(null);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        refreshAuth(session.access_token);
      }
    }).data.subscription;

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [refreshAuth]);

  const value: AuthContextValue = {
    user,
    isAuthenticated: user !== null,
    isAdmin: user?.isAdmin === true,
    loading,
    refreshAuth,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
