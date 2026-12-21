"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { isStaff } from "@/lib/plans";

export interface StaffSession {
  configured: boolean;
  loading: boolean;
  email: string | null;
  /** null while unknown (signed out or still checking) */
  staff: boolean | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
}

export function useStaffSession(): StaffSession {
  const [loading, setLoading] = useState(supabaseConfigured);
  const [email, setEmail] = useState<string | null>(null);
  const [staff, setStaff] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyUser = useCallback(async (userEmail: string | null) => {
    setEmail(userEmail);
    if (!userEmail) {
      setStaff(null);
      return;
    }
    try {
      setStaff(await isStaff(supabase));
    } catch (e) {
      setStaff(null);
      setError(e instanceof Error ? e.message : "Could not check access");
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => (active ? applyUser(data.session?.user.email ?? null) : undefined))
      .catch(() => undefined)
      .finally(() => active && setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: calling Supabase inside this callback can deadlock the auth lock.
      setTimeout(() => {
        if (active) void applyUser(session?.user.email ?? null);
      }, 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [applyUser]);

  const signIn = useCallback(async (userEmail: string, password: string) => {
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: userEmail.trim(), password });
    if (err) {
      setError(err.message);
      return false;
    }
    return true;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return { configured: supabaseConfigured, loading, email, staff, error, signIn, signOut };
}
