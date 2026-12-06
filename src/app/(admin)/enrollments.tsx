import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { enrollmentSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Student = Database['public']['Tables']['profiles']['Row'];
type SchoolClass = Database['public']['Tables']['classes']['Row'];
type Enrollment = Database['public']['Tables']['enrollments']['Row'];
type EnrollmentListItem = Enrollment & { studentName: string; className: string };

export default function EnrollmentsScreen() {
  const styles = useThemedStyles(baseStyles);
  const role = useAuthStore((state) => state.profile?.role);
  const schoolId = useAuthStore((state) => state.profile?.school_id ?? null);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentListItem[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [classId, setClassId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const filteredStudents = useMemo(() => {
    const search = studentSearch.trim().toLocaleLowerCase();
    return students
      .filter((student) => !search || student.full_name.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [studentSearch, students]);

  const filteredClasses = useMemo(() => {
    const search = classSearch.trim().toLocaleLowerCase();
    return classes
      .filter((item) => !search || item.name.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [classSearch, classes]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getSupabase()
        .from('profiles')
        .select('id, school_id, role, full_name, email, active')
        .eq('role', 'student')
        .eq('active', true)
        .order('full_name'),
      getSupabase()
        .from('classes')
        .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
        .eq('active', true)
        .order('name'),
    ]).then(([studentResult, classResult]) => {
      if (!active) return;
      if (studentResult.error) setError(studentResult.error.message);
      else setStudents(studentResult.data ?? []);
      if (classResult.error) setError(classResult.error.message);
      else setClasses(classResult.data ?? []);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar alunos e turmas.');
    });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadEnrollments() {
      const { data, error: queryError } = await getSupabase()
        .from('enrollments')
        .select('id, school_id, student_id, class_id, enrollment_date, status, created_at')
        .order('enrollment_date', { ascending: false });
      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      if (!data?.length) {
        setEnrollments([]);
        setLoading(false);
        return;
      }

      const studentIds = [...new Set(data.map((row) => row.student_id))];
      const classIds = [...new Set(data.map((row) => row.class_id))];
      const [studentResult, classResult] = await Promise.all([
        getSupabase().from('profiles').select('id, school_id, role, full_name, email, active').in('id', studentIds),
        getSupabase().from('classes').select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at').in('id', classIds),
      ]);
      if (!active) return;
      if (studentResult.error) setError(studentResult.error.message);
      if (classResult.error) setError(classResult.error.message);
      const studentNames = new Map((studentResult.data ?? []).map((item) => [item.id, item.full_name]));
      const classNames = new Map((classResult.data ?? []).map((item) => [item.id, item.name]));
      setEnrollments(data.map((row) => ({
        ...row,
        studentName: studentNames.get(row.student_id) ?? 'Aluno indisponível',
        className: classNames.get(row.class_id) ?? 'Turma indisponível',
      })));
      setLoading(false);
    }

    void loadEnrollments().catch((loadError: unknown) => {
      if (active) {
        setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar matrículas.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [refreshKey]);

  async function saveEnrollment() {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Associe esta conta a uma escola antes de matricular alunos.');
      return;
    }
    const parsed = enrollmentSchema.safeParse({
      student_id: studentId,
      class_id: classId,
      enrollment_date: new Date().toISOString().slice(0, 10),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Selecione um aluno e uma turma.');
      return;
    }

    setSaving(true);
    const { error: saveError } = await getSupabase()
      .from('enrollments')
      .upsert(
        { school_id: schoolId, ...parsed.data, status: 'active' },
        { onConflict: 'student_id,class_id' }
      );
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }

    setNotice('Matrícula ativa.');
    setStudentId('');
    setClassId('');
    setStudentSearch('');
    setClassSearch('');
    setRefreshKey((key) => key + 1);
  }

  async function deactivate(enrollment: EnrollmentListItem) {
    const { error: updateError } = await getSupabase()
      .from('enrollments')
      .update({ status: 'inactive' })
      .eq('id', enrollment.id);
    if (updateError) setError(updateError.message);
    else setRefreshKey((key) => key + 1);
  }

  return (
    <Can role={['admin', 'secretary']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Matrículas</Text>
          <Text style={styles.subtitle}>Vincule alunos a turmas e acompanhe as matrículas.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova matrícula</Text>
          <TextField label="Buscar aluno" value={studentSearch} onChangeText={setStudentSearch} placeholder="Digite o nome" />
          {filteredStudents.map((student) => (
            <TouchableOpacity
              key={student.id}
              onPress={() => setStudentId(student.id)}
              style={[styles.option, studentId === student.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, studentId === student.id && styles.optionTextSelected]}>
                {student.full_name}
              </Text>
            </TouchableOpacity>
          ))}
          <TextField label="Buscar turma" value={classSearch} onChangeText={setClassSearch} placeholder="Digite o nome da turma" />
          {filteredClasses.map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => setClassId(item.id)}
              style={[styles.option, classId === item.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, classId === item.id && styles.optionTextSelected]}>
                {item.name} · {item.academic_year} · {item.shift}
              </Text>
            </TouchableOpacity>
          ))}
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          {students.length === 0 && <Text style={styles.muted}>Cadastre alunos antes de criar matrículas.</Text>}
          {classes.length === 0 && <Text style={styles.muted}>Cadastre turmas antes de criar matrículas.</Text>}
          <PrimaryButton label="Ativar matrícula" loading={saving} onPress={() => { void saveEnrollment(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Histórico de matrículas</Text>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {loading && <Text style={styles.muted}>Carregando matrículas…</Text>}
        {!loading && enrollments.length === 0 && <Text style={styles.muted}>Nenhuma matrícula encontrada.</Text>}
        {enrollments.map((item) => (
          <View key={item.id} style={styles.item}>
            <View style={styles.itemCopy}>
              <Text style={styles.itemTitle}>{item.studentName}</Text>
              <Text style={styles.muted}>{item.className} · {item.enrollment_date}</Text>
              <Text style={[styles.status, item.status === 'active' ? styles.active : styles.inactive]}>
                {item.status === 'active' ? 'Ativa' : item.status === 'transferred' ? 'Transferida' : 'Inativa'}
              </Text>
            </View>
            {item.status === 'active' && (
              <TouchableOpacity onPress={() => { void deactivate(item); }} style={styles.itemAction}>
                <Text style={styles.refresh}>Desativar</Text>
              </TouchableOpacity>
            )}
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
  form: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  option: { padding: 11, borderRadius: 9, backgroundColor: '#f1f5f9' },
  optionSelected: { backgroundColor: '#2563eb' },
  optionText: { color: '#334155', fontSize: 14 },
  optionTextSelected: { color: '#fff', fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  itemCopy: { flex: 1, gap: 4 },
  itemTitle: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  itemAction: { padding: 8 },
  muted: { color: '#64748b', fontSize: 14 },
  status: { fontSize: 12, fontWeight: '700' },
  active: { color: '#15803d' },
  inactive: { color: '#b45309' },
});
