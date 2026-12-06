import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

export function useAttendance(studentId: string | null) {
  const [attendance, setAttendance] = useState<{ date: string; status: string }[]>([]);
  useEffect(() => {
    if (!studentId) return;
    void getSupabase().from('attendance').select('date, status').eq('student_id', studentId).order('date', { ascending: false }).then(({ data }) => setAttendance((data ?? []) as { date: string; status: string }[]));
  }, [studentId]);
  return attendance;
}
