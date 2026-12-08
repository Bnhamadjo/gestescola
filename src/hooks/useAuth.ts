import { useEffect } from 'react';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Profile } from '@/types/app';

export function useAuth() {
  const { setSession, setProfile, setLoading } = useAuthStore();

  useEffect(() => {
    const client = getSupabase();
    async function loadProfile(userId: string) {
      const { data, error } = await client
        .from('profiles')
        .select('id, school_id, role, full_name, email, active')
        .eq('id', userId)
        .single();
      if (error) {
        console.error(error);
        setProfile(null);
        setLoading(false);
        return;
      }

      let schoolLifecycleStatus: Profile['school_lifecycle_status'] = 'active';
      if (data.role !== 'super_admin') {
        schoolLifecycleStatus = 'unavailable';
        if (data.school_id) {
          const { data: school, error: schoolError } = await client
            .from('schools')
            .select('lifecycle_status')
            .eq('id', data.school_id)
            .maybeSingle();
          if (schoolError) console.error(schoolError);
          else if (school) schoolLifecycleStatus = school.lifecycle_status;
        }
      }

      setProfile({ ...data, school_lifecycle_status: schoolLifecycleStatus });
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