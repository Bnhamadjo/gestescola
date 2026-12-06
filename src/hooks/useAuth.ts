import { useEffect } from 'react';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

export function useAuth() {
  const { setSession, setProfile, setLoading } = useAuthStore();

  useEffect(() => {
    const client = getSupabase();
    async function loadProfile(userId: string) {
      const { data, error } = await client
        .from('profiles')
        .select('id, school_id, role, full_name, email')
        .eq('id', userId)
        .single();
      if (error) { console.error(error); setLoading(false); return; }
      setProfile(data);
      setLoading(false);
    }

    client.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) loadProfile(session.user.id);
      else setLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_e, session) => {
      setSession(session);
      if (session?.user) loadProfile(session.user.id);
      else { setProfile(null); setLoading(false); }
    });

    return () => sub.subscription.unsubscribe();
  }, [setLoading, setProfile, setSession]);
}