'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import type {
  MandalMembershipSummary,
  MeResponse,
  Permission,
  SelectMandalResponse,
} from '@baps-sabha/shared';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { clearAllQueryCache } from '@/lib/queryCache';

const SELECTED_MANDAL_STORAGE_KEY = 'baps_sabha_selected_mandal_id';

interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  me: MeResponse | null;
  selectedMandal: MandalMembershipSummary | null;
  mandalPermissions: Permission[];
  authError: string | null;
  refreshMe: (activeSession?: Session | null) => Promise<MeResponse | null>;
  selectMandal: (mandalId: string) => Promise<SelectMandalResponse>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [selectedMandal, setSelectedMandal] = useState<MandalMembershipSummary | null>(null);
  const [mandalPermissions, setMandalPermissions] = useState<Permission[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthState = useCallback(() => {
    clearAllQueryCache();
    setMe(null);
    setSelectedMandal(null);
    setMandalPermissions([]);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SELECTED_MANDAL_STORAGE_KEY);
    }
  }, []);

  const selectMandalWithToken = useCallback(
    async (mandalId: string, token: string): Promise<SelectMandalResponse> => {
      const result = await apiFetch<SelectMandalResponse>('/api/v1/me/select-mandal', {
        method: 'POST',
        accessToken: token,
        body: JSON.stringify({ mandalId }),
      });
      setSelectedMandal(result.mandal);
      setMandalPermissions(result.permissions);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(SELECTED_MANDAL_STORAGE_KEY, result.mandal.mandalId);
      }
      return result;
    },
    []
  );

  const refreshMe = useCallback(
    async (activeSession?: Session | null): Promise<MeResponse | null> => {
      const targetSession = activeSession ?? sessionRef.current;
      if (!targetSession?.access_token) {
        clearAuthState();
        return null;
      }

      sessionRef.current = targetSession;
      setSession(targetSession);

      try {
        setAuthError(null);
        const meData = await apiFetch<MeResponse>('/api/v1/me', {
          accessToken: targetSession.access_token,
        });
        setMe(meData);

        const storedMandalId =
          typeof window !== 'undefined'
            ? window.localStorage.getItem(SELECTED_MANDAL_STORAGE_KEY)
            : null;
        const candidateMandalId = storedMandalId ?? meData.defaultMandalId;

        if (
          meData.defaultMandal &&
          meData.defaultMandalPermissions &&
          candidateMandalId === meData.defaultMandal.mandalId
        ) {
          setSelectedMandal(meData.defaultMandal);
          setMandalPermissions(meData.defaultMandalPermissions);
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(
              SELECTED_MANDAL_STORAGE_KEY,
              meData.defaultMandal.mandalId
            );
          }
        } else if (candidateMandalId) {
          try {
            await selectMandalWithToken(candidateMandalId, targetSession.access_token);
          } catch {
            setSelectedMandal(null);
            setMandalPermissions([]);
            if (typeof window !== 'undefined') {
              window.localStorage.removeItem(SELECTED_MANDAL_STORAGE_KEY);
            }
          }
        }

        return meData;
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 401) {
          clearAuthState();
          sessionRef.current = null;
          setSession(null);
          router.replace('/login?reason=expired');
          return null;
        }
        setAuthError(err instanceof Error ? err.message : 'Failed to load user profile');
        return null;
      }
    },
    [clearAuthState, router, selectMandalWithToken]
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      sessionRef.current = data.session;
      setSession(data.session);
      if (data.session) {
        await refreshMe(data.session);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      sessionRef.current = nextSession;
      setSession(nextSession);

      if (event === 'SIGNED_OUT' || !nextSession) {
        clearAuthState();
        return;
      }

      if (event === 'TOKEN_REFRESHED') {
        await refreshMe(nextSession);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [clearAuthState, refreshMe]);

  const selectMandal = useCallback(
    async (mandalId: string): Promise<SelectMandalResponse> => {
      const token = sessionRef.current?.access_token;
      if (!token) {
        throw new ApiRequestError(401, 'UNAUTHENTICATED', 'Session expired');
      }
      clearAllQueryCache();
      return selectMandalWithToken(mandalId, token);
    },
    [selectMandalWithToken]
  );

  const logout = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const token = sessionRef.current?.access_token;
    if (token) {
      await apiFetch('/api/v1/auth/logout', {
        method: 'POST',
        accessToken: token,
      }).catch(() => undefined);
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    clearAuthState();
    sessionRef.current = null;
    setSession(null);
    router.replace('/login');
  }, [clearAuthState, router]);

  const value = useMemo(
    () => ({
      loading,
      session,
      me,
      selectedMandal,
      mandalPermissions,
      authError,
      refreshMe,
      selectMandal,
      logout,
    }),
    [
      authError,
      loading,
      logout,
      mandalPermissions,
      me,
      refreshMe,
      selectMandal,
      selectedMandal,
      session,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
