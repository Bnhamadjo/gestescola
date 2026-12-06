import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { CLASS_SHIFT_OPTIONS, type ClassShift, formatClassShift } from '@/lib/classShifts';
import { formatGradeLevel } from '@/lib/formatters';
import { classSchema } from '@/lib/validators';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type SchoolClass = Database['public']['Tables']['classes']['Row'];

export default function ClassesScreen() {
  const styles = useThemedStyles(baseStyles);
  const role = useAuthStore((state) => state.profile?.role);
  const schoolId = useAuthStore((state) => state.profile?.school_id ?? null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [shift, setShift] = useState<ClassShift>('morning');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const request = getSupabase()
      .from('classes')
      .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
      .order('academic_year', { ascending: false })
      .order('name');
    void Promise.resolve(request)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setClasses(data ?? []);
      })
      .catch((queryError: unknown) => {
        if (active) setError(queryError instanceof Error ? queryError.message : 'Falha ao carregar turmas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshKey]);

  async function createClass() {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Associe esta conta a uma escola antes de cadastrar turmas.');
      return;
    }

    const parsed = classSchema.safeParse({
      name,
      grade_level: gradeLevel,
      academic_year: academicYear,
      shift,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da turma.');
      return;
    }

    setSaving(true);
    const { error: insertError } = await getSupabase()
      .from('classes')
      .insert({ school_id: schoolId, ...parsed.data });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }

    setName('');
    setGradeLevel('');
    setNotice('Turma cadastrada.');
    setRefreshKey((key) => key + 1);
  }

  async function toggleActive(item: SchoolClass) {
    setError(null);
    const { error: updateError } = await getSupabase()
      .from('classes')
      .update({ active: !item.active })
      .eq('id', item.id);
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
          <Text style={styles.title}>Turmas</Text>
          <Text style={styles.subtitle}>Cadastre e acompanhe as turmas da escola.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova turma</Text>
          <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: 9.º A" />
          <TextField
            label="Ano/série"
            value={gradeLevel}
            onChangeText={setGradeLevel}
            placeholder="Ex.: 9"
            keyboardType="number-pad"
          />
          <TextField label="Ano letivo" value={academicYear} onChangeText={setAcademicYear} keyboardType="number-pad" />
          <ChoiceChips
            label="Turno"
            value={shift}
            options={CLASS_SHIFT_OPTIONS}
            onChange={setShift}
          />
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Cadastrar turma" loading={saving} onPress={() => { void createClass(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Turmas cadastradas</Text>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {loading && <Text style={styles.muted}>Carregando turmas…</Text>}
        {!loading && classes.length === 0 && <Text style={styles.empty}>Nenhuma turma cadastrada.</Text>}
        {classes.map((item) => (
          <View key={item.id} style={styles.item}>
            <View style={styles.itemCopy}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              <Text style={styles.muted}>
                {formatGradeLevel(item.grade_level)} · {item.academic_year} · {formatClassShift(item.shift)}
              </Text>
              <Text style={[styles.status, item.active ? styles.active : styles.inactive]}>
                {item.active ? 'Ativa' : 'Inativa'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => { void toggleActive(item); }} style={styles.itemAction}>
              <Text style={styles.refresh}>{item.active ? 'Desativar' : 'Reativar'}</Text>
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
