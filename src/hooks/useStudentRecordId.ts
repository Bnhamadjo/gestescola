import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

export function useStudentRecordId(profileId: string | null) {
  const [result, setResult] = useState<{
    profileId: string;
    studentId: string | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!profileId) return;

    let active = true;

    void Promise.resolve(getSupabase()
      .from('students')
      .select('id')
      .eq('profile_id', profileId)
      .maybeSingle())
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setResult({ profileId, studentId: null, error: queryError.message });
        } else if (!data) {
          setResult({
            profileId,
            studentId: null,
            error: 'Esta conta ainda não está vinculada a uma ficha de aluno. Peça à secretaria para verificar o cadastro.',
          });
        } else {
          setResult({ profileId, studentId: data.id, error: null });
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setResult({
            profileId,
            studentId: null,
            error: loadError instanceof Error ? loadError.message : 'Falha ao localizar a ficha do aluno.',
          });
        }
      });

    return () => { active = false; };
  }, [profileId]);

  const isCurrent = Boolean(profileId && result?.profileId === profileId);
  return {
    studentId: isCurrent ? result?.studentId ?? null : null,
    loading: Boolean(profileId) && !isCurrent,
    error: isCurrent ? result?.error ?? null : null,
  };
}
