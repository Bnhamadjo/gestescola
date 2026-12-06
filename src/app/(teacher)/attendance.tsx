import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { useClassRoster, useTeachingAssignments } from '@/hooks/useTeachingAssignments';
import { getSupabase } from '@/lib/supabase';
import { attendanceSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type AttendanceStatus = Database['public']['Tables']['attendance']['Row']['status'];

const statuses: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'P' },
  { value: 'absent', label: 'F' },
  { value: 'late', label: 'Atraso' },
  { value: 'justified', label: 'Justificada' },
];

export default function TeacherAttendanceScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const { assignments, loading: assignmentsLoading, error: assignmentsError } = useTeachingAssignments(profile?.id ?? null);
  const [assignmentId, setAssignmentId] = useState('');
  const assignment = assignments.find((item) => item.id === assignmentId) ?? null;
  const { students, loading: studentsLoading, error: studentsError } = useClassRoster(assignment?.class_id ?? null);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [marksFor, setMarksFor] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const requestKey = assignment && today ? `${assignment.class_id}:${assignment.subject_id}:${today}` : '';

  useEffect(() => {
    let active = true;
    void Promise.resolve(getSupabase().rpc('gestescola_current_date'))
      .then(({ data, error: dateError }) => {
        if (!active) return;
        if (dateError) setError(dateError.message);
        else setToday(data);
      })
      .catch((dateError: unknown) => {
        if (active) setError(dateError instanceof Error ? dateError.message : 'Falha ao consultar a data da escola.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!assignment || !today) return;
    let active = true;
    const key = `${assignment.class_id}:${assignment.subject_id}:${today}`;
    const request = getSupabase()
      .from('attendance')
      .select('student_id, status')
      .eq('class_id', assignment.class_id)
      .eq('subject_id', assignment.subject_id)
      .eq('date', today);
    void Promise.resolve(request)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else {
          setMarks(Object.fromEntries((data ?? []).map((row) => [row.student_id, row.status])));
          setMarksFor(key);
        }
      })
      .catch((queryError: unknown) => {
        if (active) setError(queryError instanceof Error ? queryError.message : 'Falha ao carregar a frequência.');
      });
    return () => { active = false; };
  }, [assignment, today]);

  async function markAttendance(studentId: string, status: AttendanceStatus) {
    if (!assignment || !profile?.school_id || !today) return;
    setError(null);
    setNotice(null);
    const parsed = attendanceSchema.safeParse({
      student_id: studentId,
      class_id: assignment.class_id,
      subject_id: assignment.subject_id,
      date: today,
      status,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Dados de frequência inválidos.');
      return;
    }

    setSavingStudentId(studentId);
    const { error: saveError } = await getSupabase()
      .from('attendance')
      .upsert(
        { school_id: profile.school_id, ...parsed.data },
        { onConflict: 'student_id,class_id,subject_id,date' }
      );
    setSavingStudentId(null);
    if (saveError) {
      setError(saveError.message);
      return;
    }

    setMarks((current) => ({ ...current, [studentId]: status }));
    setMarksFor(requestKey);
    setNotice('Frequência salva.');
  }

  return (
    <Can role={['teacher']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Frequência</Text>
          <Text style={styles.subtitle}>
            {today ? `Registre a presença da turma para hoje, ${today}.` : 'Consultando a data oficial da escola…'}
          </Text>
        </View>
        {!assignment && error && <InlineMessage>{error}</InlineMessage>}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Turma e disciplina</Text>
          {assignmentsLoading && <Text style={styles.muted}>Carregando atribuições…</Text>}
          {assignmentsError && <InlineMessage>{assignmentsError}</InlineMessage>}
          {assignments.map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => {
                setAssignmentId(item.id);
                setMarks({});
                setMarksFor(null);
              }}
              style={[styles.assignment, assignmentId === item.id && styles.assignmentSelected]}
            >
              <Text style={[styles.assignmentTitle, assignmentId === item.id && styles.selectedText]}>
                {item.class_name} · {item.subject_name}
              </Text>
            </TouchableOpacity>
          ))}
          {!assignmentsLoading && assignments.length === 0 && !assignmentsError && (
            <InlineMessage variant="info">Ainda não há turmas atribuídas a esta conta.</InlineMessage>
          )}
        </View>

        {assignment && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Alunos matriculados</Text>
            {studentsLoading && <Text style={styles.muted}>Carregando alunos…</Text>}
            {studentsError && <InlineMessage>{studentsError}</InlineMessage>}
            {error && <InlineMessage>{error}</InlineMessage>}
            {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
            {students.map((student) => (
              <View key={student.id} style={styles.studentRow}>
                <View style={styles.studentCopy}>
                  <Text style={styles.studentName}>{student.full_name}</Text>
                  <Text style={styles.marked}>
                    {marksFor === requestKey && marks[student.id]
                      ? `Registrado: ${statusLabel(marks[student.id])}`
                      : 'Toque numa opção para registrar'}
                  </Text>
                </View>
                <View style={styles.statusGroup}>
                  {statuses.map((status) => {
                    const selected = marksFor === requestKey && marks[student.id] === status.value;
                    return (
                      <TouchableOpacity
                        key={status.value}
                        accessibilityRole="button"
                        accessibilityLabel={`${student.full_name}: ${statusLabel(status.value)}`}
                        accessibilityState={{ selected }}
                        disabled={savingStudentId === student.id}
                        onPress={() => { void markAttendance(student.id, status.value); }}
                        style={[styles.statusButton, selected && styles.statusSelected]}
                      >
                        <Text style={[styles.statusText, selected && styles.selectedText]}>{status.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {savingStudentId === student.id && <ActivityIndicator size="small" color="#2563eb" />}
              </View>
            ))}
            {!studentsLoading && students.length === 0 && !studentsError && (
              <Text style={styles.muted}>Esta turma ainda não tem alunos com matrícula ativa.</Text>
            )}
          </View>
        )}
      </ScrollView>
    </Can>
  );
}

function statusLabel(status: AttendanceStatus) {
  const labels: Record<AttendanceStatus, string> = {
    present: 'Presente',
    absent: 'Falta',
    late: 'Atraso',
    justified: 'Justificada',
  };
  return labels[status];
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  section: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  assignment: { padding: 12, borderRadius: 10, backgroundColor: '#f1f5f9' },
  assignmentSelected: { backgroundColor: '#2563eb' },
  assignmentTitle: { color: '#0f172a', fontWeight: '700' },
  selectedText: { color: '#fff' },
  studentRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  studentCopy: { flex: 1, minWidth: 150, gap: 4 },
  studentName: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
  marked: { color: '#64748b', fontSize: 12 },
  statusGroup: { flexDirection: 'row', gap: 5 },
  statusButton: { minWidth: 37, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#e2e8f0', paddingHorizontal: 7 },
  statusSelected: { backgroundColor: '#2563eb' },
  statusText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
});
