import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { buildTableDocument, exportPdfFile } from '@/lib/exports';
import { formatScore } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type ChildProfile = Pick<
  Database['public']['Tables']['students']['Row'],
  'id' | 'school_id' | 'profile_id' | 'student_number' | 'full_name' | 'email' | 'active'
>;
type ChildAverage = Database['public']['Views']['gestescola_student_term_averages']['Row'] & { subjectName: string };
type ChildAttendance = Database['public']['Views']['gestescola_student_attendance_pct']['Row'] & { className: string };
type Child = ChildProfile & {
  relationship: string;
  schoolName: string;
  minimumGrade: number;
  classes: string[];
  averages: ChildAverage[];
  attendance: ChildAttendance[];
};

export default function ChildrenScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const parentId = profile?.id;
  const [children, setChildren] = useState<Child[]>([]);
  const [exportingStudentId, setExportingStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!parentId) return;
    const currentParentId = parentId;
    let active = true;

    async function loadChildren() {
      const { data: links, error: linkError } = await getSupabase()
        .from('guardians')
        .select('id, parent_id, student_id, relationship, created_at')
        .eq('parent_id', currentParentId);
      if (linkError) throw linkError;
      if (!links?.length) {
        if (active) setChildren([]);
        return;
      }

      const studentIds = [...new Set(links.map((link) => link.student_id))];
      const [profileResult, enrollmentResult, averageResult, attendanceResult] = await Promise.all([
        getSupabase()
          .from('students')
          .select('id, school_id, profile_id, student_number, full_name, email, active')
          .in('id', studentIds)
          .eq('active', true),
        getSupabase()
          .from('enrollments')
          .select('student_id, class_id')
          .in('student_id', studentIds)
          .eq('status', 'active'),
        getSupabase()
          .from('gestescola_student_term_averages')
          .select('school_id, student_id, subject_id, term, weighted_average')
          .in('student_id', studentIds)
          .order('term'),
        getSupabase()
          .from('gestescola_student_attendance_pct')
          .select('school_id, student_id, class_id, attendance_pct')
          .in('student_id', studentIds),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (enrollmentResult.error) throw enrollmentResult.error;
      if (averageResult.error) throw averageResult.error;
      if (attendanceResult.error) throw attendanceResult.error;

      const classIds = [...new Set([
        ...(enrollmentResult.data ?? []).map((item) => item.class_id),
        ...(attendanceResult.data ?? []).map((item) => item.class_id),
      ])];
      const classNames = new Map<string, string>();
      if (classIds.length) {
        const classResult = await getSupabase()
          .from('classes')
          .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
          .in('id', classIds);
        if (classResult.error) throw classResult.error;
        for (const item of classResult.data ?? []) classNames.set(item.id, item.name);
      }
      const subjectIds = [...new Set((averageResult.data ?? []).map((item) => item.subject_id))];
      const subjectNames = new Map<string, string>();
      if (subjectIds.length) {
        const subjectResult = await getSupabase()
          .from('subjects')
          .select('id, school_id, name, code, workload_hours, active, created_at')
          .in('id', subjectIds);
        if (subjectResult.error) throw subjectResult.error;
        for (const item of subjectResult.data ?? []) subjectNames.set(item.id, item.name);
      }
      const schoolIds = [...new Set((profileResult.data ?? [])
        .map((item) => item.school_id)
        .filter((id): id is string => id !== null))];
      const schoolNames = new Map<string, string>();
      const minimumGrades = new Map<string, number>();
      if (schoolIds.length) {
        const schoolResult = await getSupabase()
          .from('schools')
          .select('id, name, min_grade')
          .in('id', schoolIds);
        if (schoolResult.error) throw schoolResult.error;
        for (const school of schoolResult.data ?? []) {
          schoolNames.set(school.id, school.name);
          minimumGrades.set(school.id, school.min_grade);
        }
      }

      const enrollmentsByStudent = new Map<string, string[]>();
      for (const enrollment of enrollmentResult.data ?? []) {
        const names = enrollmentsByStudent.get(enrollment.student_id) ?? [];
        const name = classNames.get(enrollment.class_id);
        if (name) names.push(name);
        enrollmentsByStudent.set(enrollment.student_id, names);
      }
      const averagesByStudent = new Map<string, ChildAverage[]>();
      for (const average of averageResult.data ?? []) {
        const items = averagesByStudent.get(average.student_id) ?? [];
        items.push({
          ...average,
          subjectName: subjectNames.get(average.subject_id) ?? 'Disciplina',
        });
        averagesByStudent.set(average.student_id, items);
      }
      const attendanceByStudent = new Map<string, ChildAttendance[]>();
      for (const item of attendanceResult.data ?? []) {
        const records = attendanceByStudent.get(item.student_id) ?? [];
        records.push({
          ...item,
          className: classNames.get(item.class_id) ?? 'Turma',
        });
        attendanceByStudent.set(item.student_id, records);
      }

      const profilesById = new Map((profileResult.data ?? []).map((item) => [item.id, item]));
      if (active) {
        setError(null);
        setChildren(links.flatMap((link) => {
          const child = profilesById.get(link.student_id);
          return child ? [{
            ...child,
            relationship: link.relationship,
            schoolName: schoolNames.get(child.school_id ?? '') ?? 'Escola',
            minimumGrade: minimumGrades.get(child.school_id ?? '') ?? 10,
            classes: enrollmentsByStudent.get(child.id) ?? [],
            averages: averagesByStudent.get(child.id) ?? [],
            attendance: attendanceByStudent.get(child.id) ?? [],
          }] : [];
        }));
      }
    }

    void loadChildren()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar os vínculos familiares.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [parentId]);

  async function exportReport(child: Child) {
    setError(null);
    setNotice(null);
    setExportingStudentId(child.id);
    try {
      if (child.averages.length === 0) throw new Error(`Ainda não há médias para o boletim de ${child.full_name}.`);
      const rows = child.averages.map((item) => {
        const value = Number(item.weighted_average);
        const result = value >= child.minimumGrade
          ? 'Aprovado'
          : value >= 8 ? 'Recuperação' : 'Reprovado';
        return [
          item.subjectName,
          item.term,
          formatScore(value),
          result,
        ];
      });
      const html = buildTableDocument(
        `${child.schoolName} — Boletim escolar`,
        `Aluno: ${child.full_name} · Nota mínima: ${formatScore(child.minimumGrade)}`,
        ['Disciplina', 'Período', 'Média ponderada', 'Situação'],
        rows,
      );
      await exportPdfFile(html, `boletim-${child.full_name}`);
      setNotice(`Boletim de ${child.full_name} preparado.`);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao gerar o boletim.');
    } finally {
      setExportingStudentId(null);
    }
  }

  return (
    <Can role={['parent']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Meus filhos</Text>
          <Text style={styles.subtitle}>Alunos vinculados à sua conta.</Text>
        </View>
        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
        {loading && <Text style={styles.muted}>Carregando vínculos…</Text>}
        {!loading && !error && children.length === 0 && (
          <InlineMessage variant="info">Ainda não há alunos vinculados. Peça à administração da escola para adicionar o vínculo.</InlineMessage>
        )}
        {children.map((child) => (
          <View key={child.id} style={styles.card}>
            <Text style={styles.name}>{child.full_name}</Text>
            <Text style={styles.muted}>Vínculo: {child.relationship}</Text>
            <Text style={styles.classLabel}>Turmas atuais</Text>
            {child.classes.length
              ? child.classes.map((name) => <Text key={name} style={styles.classItem}>{name}</Text>)
              : <Text style={styles.muted}>Sem matrícula ativa</Text>}
            <Text style={styles.classLabel}>Desempenho</Text>
            {child.averages.length
              ? child.averages.map((item) => (
                <Text key={`${item.subject_id}-${item.term}`} style={styles.metric}>
                  {item.subjectName} · {item.term}: {Number(item.weighted_average).toFixed(1)}
                </Text>
              ))
              : <Text style={styles.muted}>Ainda não há médias disponíveis.</Text>}
            <Text style={styles.classLabel}>Frequência</Text>
            {child.attendance.length
              ? child.attendance.map((item) => (
                <Text key={item.class_id} style={styles.metric}>
                  {item.className}: {item.attendance_pct === null
                    ? 'Sem registros válidos'
                    : `${Number(item.attendance_pct).toFixed(1)}%`}
                </Text>
              ))
              : <Text style={styles.muted}>Ainda não há frequência registrada.</Text>}
            <TouchableOpacity
              accessibilityRole="button"
              disabled={exportingStudentId !== null || child.averages.length === 0}
              onPress={() => { void exportReport(child); }}
              style={styles.reportButton}
            >
              <Text style={styles.reportButtonText}>
                {exportingStudentId === child.id ? 'A preparar boletim…' : 'Guardar boletim PDF'}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 14 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  card: { padding: 16, gap: 8, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  name: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  classLabel: { color: '#334155', fontWeight: '700', marginTop: 5 },
  classItem: { color: '#1d4ed8', padding: 9, backgroundColor: '#eff6ff', borderRadius: 8 },
  metric: { color: '#334155', fontSize: 14, lineHeight: 20 },
  reportButton: { alignSelf: 'flex-start', marginTop: 7, paddingVertical: 6 },
  reportButtonText: { color: '#2563eb', fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14 },
});
