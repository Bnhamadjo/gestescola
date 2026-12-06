import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { PaymentHistory } from '@/components/payments/PaymentHistory';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

type ChildOption = { id: string; full_name: string };

export default function ParentPaymentsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const parentId = profile?.id;
  const [children, setChildren] = useState<ChildOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!parentId) return;
    const currentParentId = parentId;
    let active = true;
    async function loadChildren() {
      const { data: links, error: linkError } = await getSupabase()
        .from('guardians')
        .select('student_id')
        .eq('parent_id', currentParentId);
      if (linkError) throw linkError;
      const ids = [...new Set((links ?? []).map((link) => link.student_id))];
      if (ids.length === 0) {
        if (active) setChildren([]);
        return;
      }
      const { data, error: profileError } = await getSupabase()
        .from('students')
        .select('id, full_name')
        .in('id', ids)
        .eq('active', true)
        .order('full_name');
      if (profileError) throw profileError;
      if (active) setChildren(data ?? []);
    }

    void loadChildren()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar os alunos vinculados.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [parentId]);

  const studentNames = Object.fromEntries(children.map((child) => [child.id, child.full_name]));

  return (
    <Can role={['parent']} currentRole={profile?.role}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>Recibos dos filhos</Text>
          <Text style={styles.subtitle}>Pagamentos e recibos PDF dos alunos vinculados à sua conta.</Text>
        </View>
        {error && <InlineMessage>{error}</InlineMessage>}
        {loading ? (
          <Text style={styles.message}>Carregando vínculos familiares…</Text>
        ) : children.length === 0 ? (
          <Text style={styles.message}>Não há alunos ativos vinculados à sua conta.</Text>
        ) : (
          <PaymentHistory studentIds={children.map((child) => child.id)} studentNames={studentNames} />
        )}
      </View>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  header: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 10, gap: 5 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', lineHeight: 20 },
  message: { color: '#64748b', padding: 18 },
});
