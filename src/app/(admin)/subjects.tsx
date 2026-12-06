import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { subjectSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Subject = Database['public']['Tables']['subjects']['Row'];

export default function SubjectsScreen() {
  const styles = useThemedStyles(baseStyles);
  const role = useAuthStore((state) => state.profile?.role);
  const schoolId = useAuthStore((state) => state.profile?.school_id ?? null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [workload, setWorkload] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const request = getSupabase()
      .from('subjects')
      .select('id, school_id, name, code, workload_hours, active, created_at')
      .order('name');
    void Promise.resolve(request)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setSubjects(data ?? []);
      })
      .catch((queryError: unknown) => {
        if (active) setError(queryError instanceof Error ? queryError.message : 'Falha ao carregar disciplinas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshKey]);

  async function createSubject() {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Associe esta conta a uma escola antes de cadastrar disciplinas.');
      return;
    }

    const parsed = subjectSchema.safeParse({
      name,
      code,
      workload_hours: workload,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da disciplina.');
      return;
    }

    setSaving(true);
    const { error: insertError } = await getSupabase().from('subjects').insert({
      school_id: schoolId,
      name: parsed.data.name,
      code: parsed.data.code || null,
      workload_hours: parsed.data.workload_hours,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }

    setName('');
    setCode('');
    setWorkload('');
    setNotice('Disciplina cadastrada.');
    setRefreshKey((key) => key + 1);
  }

  async function toggleActive(subject: Subject) {
    setError(null);
    const { error: updateError } = await getSupabase()
      .from('subjects')
      .update({ active: !subject.active })
      .eq('id', subject.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setRefreshKey((key) => key + 1);
  }

  return (
    <Can role={['admin', 'super_admin']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Disciplinas</Text>
          <Text style={styles.subtitle}>Organize as matérias e cargas horárias da escola.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova disciplina</Text>
          <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Matemática" />
          <TextField label="Código (opcional)" value={code} onChangeText={setCode} placeholder="Ex.: MAT-09" />
          <TextField label="Carga horária (horas)" value={workload} onChangeText={setWorkload} keyboardType="number-pad" />
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Cadastrar disciplina" loading={saving} onPress={() => { void createSubject(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Disciplinas cadastradas</Text>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {loading && <Text style={styles.muted}>Carregando disciplinas…</Text>}
        {!loading && subjects.length === 0 && <Text style={styles.empty}>Nenhuma disciplina cadastrada.</Text>}
        {subjects.map((subject) => (
          <View key={subject.id} style={styles.item}>
            <View style={styles.itemCopy}>
              <Text style={styles.itemTitle}>{subject.name}</Text>
              <Text style={styles.muted}>
                {[subject.code, subject.workload_hours ? `${subject.workload_hours} h` : null]
                  .filter(Boolean)
                  .join(' · ') || 'Sem código ou carga horária'}
              </Text>
              <Text style={[styles.status, subject.active ? styles.active : styles.inactive]}>
                {subject.active ? 'Ativa' : 'Inativa'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => { void toggleActive(subject); }} style={styles.itemAction}>
              <Text style={styles.refresh}>{subject.active ? 'Desativar' : 'Reativar'}</Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 14, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  itemCopy: { flex: 1, gap: 4 },
  itemTitle: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  itemAction: { padding: 8 },
  muted: { color: '#64748b', fontSize: 14 },
  empty: { color: '#64748b', paddingVertical: 12 },
  status: { fontSize: 12, fontWeight: '700' },
  active: { color: '#15803d' },
  inactive: { color: '#b45309' },
});
