import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { useClassRoster } from '@/hooks/useTeachingAssignments';
import { formatClassShift } from '@/lib/classShifts';
import { formatGradeLevel } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type HomeroomClass = Database['public']['Tables']['classes']['Row'];

export default function TeacherClassesScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const teacherId = profile?.id ?? null;
  const schoolId = profile?.school_id ?? null;
  const [classes, setClasses] = useState<HomeroomClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadClasses() {
      if (!teacherId || !schoolId) {
        setError('Esta conta de professor não está associada a uma escola.');
        setClasses([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const { data, error: queryError } = await getSupabase()
          .from('classes')
          .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
          .eq('school_id', schoolId)
          .eq('homeroom_teacher_id', teacherId)
          .eq('active', true)
          .order('academic_year', { ascending: false })
          .order('name');
        if (queryError) throw queryError;
        if (active) setClasses(data ?? []);
      } catch (loadError: unknown) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as suas turmas.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadClasses();
    return () => { active = false; };
  }, [schoolId, teacherId]);

  return (
    <Can role={['teacher']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>As minhas turmas</Text>
          <Text style={styles.subtitle}>Consulte os alunos com matrícula ativa nas turmas em que é professor titular.</Text>
        </View>
        {loading && <Text style={styles.muted}>Carregando turmas…</Text>}
        {error && <InlineMessage>{error}</InlineMessage>}
        {!loading && !error && classes.length === 0 && (
          <InlineMessage variant="info">Ainda não há turmas atribuídas a esta conta.</InlineMessage>
        )}
        {classes.map((item) => <HomeroomClassCard key={item.id} schoolClass={item} />)}
      </ScrollView>
    </Can>
  );
}

function HomeroomClassCard({ schoolClass }: { schoolClass: HomeroomClass }) {
  const styles = useThemedStyles(baseStyles);
  const { students, loading, error } = useClassRoster(schoolClass.id);

  return (
    <View style={styles.card}>
      <Text style={styles.className}>{schoolClass.name}</Text>
      <Text style={styles.muted}>
        {formatGradeLevel(schoolClass.grade_level)} · {schoolClass.academic_year} · {formatClassShift(schoolClass.shift)}
      </Text>
      <Text style={styles.sectionTitle}>Alunos</Text>
      {loading && <Text style={styles.muted}>Carregando alunos…</Text>}
      {error && <InlineMessage>{error}</InlineMessage>}
      {!loading && !error && students.length === 0 && (
        <Text style={styles.muted}>Esta turma ainda não tem alunos com matrícula ativa.</Text>
      )}
      {students.map((student) => (
        <View key={student.id} style={styles.studentRow}>
          <Text style={styles.studentNumber}>{student.student_number}</Text>
          <Text style={styles.studentName}>{student.full_name}</Text>
        </View>
      ))}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 16 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  card: { padding: 16, gap: 10, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  className: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  sectionTitle: { color: '#0f172a', fontSize: 16, fontWeight: '700', marginTop: 6 },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  studentRow: { flexDirection: 'row', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  studentNumber: { minWidth: 76, color: '#64748b', fontSize: 13 },
  studentName: { flex: 1, color: '#0f172a', fontWeight: '600' },
});
