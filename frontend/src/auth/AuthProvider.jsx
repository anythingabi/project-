import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [student, setStudent] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const loadSeq = useRef(0);

  const loadProfile = useCallback(async (user) => {
    if (!supabase || !user) {
      setProfile(null);
      setStudent(null);
      setIsAdmin(false);
      return;
    }

    const seq = ++loadSeq.current;
    const [profileRes, studentRes, adminRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('students')
        .select('*, faculties(name, code), departments(name, code), programmes(name)')
        .eq('id', user.id)
        .maybeSingle(),
      supabase.from('administrators').select('id, title').eq('id', user.id).maybeSingle(),
    ]);

    if (seq !== loadSeq.current) return;
    setProfile(profileRes.data || null);
    setStudent(studentRes.data || null);
    setIsAdmin(Boolean(adminRes.data));
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session || null);
      await loadProfile(data.session?.user || null);
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null);
      // Defer Supabase calls: awaiting them inside this callback can deadlock.
      setTimeout(() => {
        if (!active) return;
        loadProfile(nextSession?.user || null).finally(() => {
          if (active) setLoading(false);
        });
      }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      student,
      isAdmin,
      loading,
      refreshProfile: () => loadProfile(session?.user || null),
      signOut: async () => {
        if (supabase) await supabase.auth.signOut();
        setProfile(null);
        setStudent(null);
        setIsAdmin(false);
      },
    }),
    [session, profile, student, isAdmin, loading, loadProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
