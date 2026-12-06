import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

export function useAnnouncements(schoolId: string | null) {
  const [rows, setRows] = useState<{ id: string; title: string; body: string }[]>([]);
  useEffect(() => {
    if (!schoolId) return;
    void getSupabase().from('announcements').select('id, title, body').eq('school_id', schoolId).order('created_at', { ascending: false }).then(({ data }) => setRows((data ?? []) as { id: string; title: string; body: string }[]));
  }, [schoolId]);
  return rows;
}
