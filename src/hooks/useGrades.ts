import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

export function useGrades(studentId: string | null) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<{ term: string; weighted_average: number }[]>([]);
  useEffect(() => {
    if (!studentId) return;
    void getSupabase().from('gestescola_student_term_averages').select('term, weighted_average').eq('student_id', studentId).then(({ data, error: queryError }) => {
      setRows((data ?? []) as { term: string; weighted_average: number }[]);
      setError(queryError?.message ?? null);
      setLoading(false);
    });
  }, [studentId]);
  return { rows, loading, error };
}
