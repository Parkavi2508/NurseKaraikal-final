import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AuthUser } from '../types/clinical';
import { supabaseClient, getAccessToken } from '../utils/supabaseClient';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isPasswordRecovery: boolean;
  recoveryLinkError: boolean;
  loading: boolean;
  refreshAuth: (overrideToken?: string) => Promise<AuthUser | null>;
  clearPasswordRecovery: () => void;
  clearRecoveryLinkError: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function clearLearnerStorage(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('nursesafe_user_name');
      window.localStorage.removeItem('nursesafe_user_age');
    }
  } catch {
    // Ignore storage access errors
  }
}

export function hasRecoveryErrorParamsInUrl(
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  hash: string = typeof window !== 'undefined' ? window.location.hash : ''
): boolean {
  try {
    const normPath = (pathname || '/').replace(/\/+$/, '') || '/';
    const searchParams = new URLSearchParams(search);
    const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
    const hashParams = new URLSearchParams(rawHash);

    const hasErrorParam =
      searchParams.has('error') ||
      searchParams.has('error_code') ||
      hashParams.has('error') ||
      hashParams.has('error_code');

    if (!hasErrorParam) return false;

    const isRecoveryContext =
      normPath === '/reset-password' ||
      searchParams.get('type') === 'recovery' ||
      hashParams.get('type') === 'recovery';

    if (!isRecoveryContext) return false;

    const errorVal = (searchParams.get('error') || hashParams.get('error') || '').toLowerCase();
    const errorCode = (searchParams.get('error_code') || hashParams.get('error_code') || '').toLowerCase();

    return (
      errorCode === 'otp_expired' ||
      errorVal === 'access_denied' ||
      Boolean(errorCode) ||
      Boolean(errorVal)
    );
  } catch {
    return false;
  }
}

export function hasRecoveryParamsInUrl(
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  hash: string = typeof window !== 'undefined' ? window.location.hash : ''
): boolean {
  try {
    if (hasRecoveryErrorParamsInUrl(pathname, search, hash)) {
      return false;
    }

    const searchParams = new URLSearchParams(search);
    const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
    const hashParams = new URLSearchParams(rawHash);

    if (searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery') {
      return true;
    }

    const normPath = (pathname || '/').replace(/\/+$/, '') || '/';
    if (normPath === '/reset-password' && (searchParams.has('code') || searchParams.has('token_hash') || hashParams.has('access_token'))) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => hasRecoveryParamsInUrl());
  const [recoveryLinkError, setRecoveryLinkError] = useState<boolean>(() => hasRecoveryErrorParamsInUrl());
  const [loading, setLoading] = useState<boolean>(true);
  const reqIdRef = useRef<number>(0);
  const recoveryEventConfirmedRef = useRef<boolean>(false);

  const clearPasswordRecovery = useCallback(() => {
    recoveryEventConfirmedRef.current = false;
    setIsPasswordRecovery(false);
  }, []);

  const clearRecoveryLinkError = useCallback(() => {
    setRecoveryLinkError(false);
  }, []);

  const refreshAuth = useCallback(async (overrideToken?: string): Promise<AuthUser | null> => {
    const reqId = ++reqIdRef.current;
    try {
      const token = overrideToken ?? (await getAccessToken());
      if (!token) {
        if (reqId === reqIdRef.current) {
          setUser(null);
          if (!overrideToken && !recoveryEventConfirmedRef.current) {
            setIsPasswordRecovery(false);
          }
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
    recoveryEventConfirmedRef.current = false;
    clearLearnerStorage();
    setIsPasswordRecovery(false);
    setRecoveryLinkError(false);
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

      if (event === 'PASSWORD_RECOVERY') {
        recoveryEventConfirmedRef.current = true;
        setRecoveryLinkError(false);
        setIsPasswordRecovery(true);
        if (session?.access_token) {
          refreshAuth(session.access_token);
        } else {
          setLoading(false);
        }
        return;
      }

      if (event === 'SIGNED_OUT') {
        reqIdRef.current += 1;
        recoveryEventConfirmedRef.current = false;
        clearLearnerStorage();
        setIsPasswordRecovery(false);
        setRecoveryLinkError(false);
        setUser(null);
        setLoading(false);
        return;
      }

      if (!session?.access_token) {
        reqIdRef.current += 1;
        setUser(null);
        if (!recoveryEventConfirmedRef.current) {
          setIsPasswordRecovery(false);
        }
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
    isPasswordRecovery,
    recoveryLinkError,
    loading,
    refreshAuth,
    clearPasswordRecovery,
    clearRecoveryLinkError,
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
