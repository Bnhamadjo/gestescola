import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { useClassRoster, useTeachingAssignments } from '@/hooks/useTeachingAssignments';
import { getSupabase } from '@/lib/supabase';
import {
  GRADE_ASSESSMENT_TYPES,
  GRADE_TERMS,
  gradeSchema,
  type GradeAssessmentType,
  type GradeTerm,
} from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Grade = Database['public']['Tables']['grades']['Row'];

const assessmentLabels: Record<GradeAssessmentType, string> = {
  exam: 'Prova',
  quiz: 'Teste',
  assignment: 'Trabalho',
  project: 'Projeto',
};

const assessmentOptions = GRADE_ASSESSMENT_TYPES.map((value) => ({
  value,
  label: assessmentLabels[value],
}));

const termOptions = GRADE_TERMS.map((value) => ({
  value,
  label: `${value}º`,
}));

export default function TeacherGradesScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const { assignments, loading: assignmentsLoading, error: assignmentsError } = useTeachingAssignments(profile?.id ?? null);
  const [assignmentId, setAssignmentId] = useState('');
  const assignment = assignments.find((item) => item.id === assignmentId) ?? null;
  const { students, loading: studentsLoading, error: studentsError } = useClassRoster(assignment?.class_id ?? null);
  const [studentId, setStudentId] = useState('');
  const [term, setTerm] = useState<GradeTerm>('1');
  const [assessmentType, setAssessmentType] = useState<GradeAssessmentType>('exam');
  const [score, setScore] = useState('');
  const [weight, setWeight] = useState('1');
  const [grades, setGrades] = useState<Grade[]>([]);
  const [gradesFor, setGradesFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!assignment || !studentId) return;

    let active = true;
    const requestKey = `${assignment.id}:${studentId}`;
    const request = getSupabase()
      .from('grades')
      .select('id, school_id, student_id, subject_id, class_id, term, assessment_type, score, weight, created_by, active, created_at')
      .eq('class_id', assignment.class_id)
      .eq('subject_id', assignment.subject_id)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    void Promise.resolve(request)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setGrades(data ?? []);
        setGradesFor(requestKey);
      })
      .catch((queryError: unknown) => {
        if (active) {
          setError(queryError instanceof Error ? queryError.message : 'Falha ao carregar notas.');
          setGradesFor(requestKey);
        }
      })

    return () => { active = false; };
  }, [assignment, studentId, refreshKey]);

  async function saveGrade() {
    setError(null);
    setNotice(null);
    if (!profile?.school_id || !assignment || !studentId) {
      setError('Selecione uma turma, disciplina e aluno antes de lançar a nota.');
      return;
    }

    const parsed = gradeSchema.safeParse({
      student_id: studentId,
      subject_id: assignment.subject_id,
      class_id: assignment.class_id,
      term,
      assessment_type: assessmentType,
      score,
      weight,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da nota.');
      return;
    }

    setSaving(true);
    const { error: insertError } = await getSupabase().from('grades').insert({
      school_id: profile.school_id,
      ...parsed.data,
      created_by: profile.id,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }

    setScore('');
    setNotice('Nota registrada. O lançamento fica no histórico acadêmico.');
    setRefreshKey((key) => key + 1);
  }

  return (
    <Can role={['teacher']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Lançamento de notas</Text>
          <Text style={styles.subtitle}>Selecione uma disciplina atribuída para registrar uma avaliação.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Turma e disciplina</Text>
          {assignmentsLoading && <Text style={styles.muted}>Carregando atribuições…</Text>}
          {assignmentsError ? <InlineMessage>{assignmentsError}</InlineMessage> : null}
          {assignments.map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => {
                setAssignmentId(item.id);
                setStudentId('');
                setGrades([]);
                setGradesFor(null);
              }}
              style={[styles.option, assignmentId === item.id && styles.optionSelected]}
            >
              <Text style={[styles.optionTitle, assignmentId === item.id && styles.optionTextSelected]}>
                {item.class_name} · {item.subject_name}
              </Text>
              <Text style={[styles.optionMeta, assignmentId === item.id && styles.optionTextSelected]}>
                Toque para selecionar
              </Text>
            </TouchableOpacity>
          ))}
          {!assignmentsLoading && assignments.length === 0 && !assignmentsError && (
            <InlineMessage variant="info">Ainda não há turmas e disciplinas atribuídas a esta conta. Peça à administração para cadastrar a atribuição.</InlineMessage>
          )}

          {assignment && (
            <>
              <Text style={styles.sectionTitle}>Aluno</Text>
              {studentsLoading && <Text style={styles.muted}>Carregando alunos matriculados…</Text>}
              {studentsError ? <InlineMessage>{studentsError}</InlineMessage> : null}
              {students.map((student) => (
                <TouchableOpacity
                  key={student.id}
                  onPress={() => {
                    setStudentId(student.id);
                    setGradesFor(null);
                  }}
                  style={[styles.studentOption, studentId === student.id && styles.optionSelected]}
                >
                  <Text style={[styles.optionTitle, studentId === student.id && styles.optionTextSelected]}>
                    {student.full_name}
                  </Text>
                  {student.email ? (
                    <Text style={[styles.optionMeta, studentId === student.id && styles.optionTextSelected]}>
                      {student.email}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ))}
              {!studentsLoading && students.length === 0 && !studentsError && (
                <InlineMessage variant="info">Esta turma ainda não tem alunos com matrícula ativa.</InlineMessage>
              )}
            </>
          )}

          {assignment && studentId ? (
            <>
              <Text style={styles.sectionTitle}>Avaliação</Text>
              <ChoiceChips label="Período" value={term} options={termOptions} onChange={setTerm} />
              <ChoiceChips label="Tipo de avaliação" value={assessmentType} options={assessmentOptions} onChange={setAssessmentType} />
              <TextField label="Nota (0 a 20)" value={score} onChangeText={setScore} keyboardType="decimal-pad" placeholder="Ex.: 15,5" />
              <TextField label="Peso" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="1" />
              {error ? <InlineMessage>{error}</InlineMessage> : null}
              {notice ? <InlineMessage variant="success">{notice}</InlineMessage> : null}
              <PrimaryButton label="Registrar nota" loading={saving} onPress={() => { void saveGrade(); }} />
            </>
          ) : null}
        </View>

        {assignment && studentId ? (
          <View style={styles.history}>
            <Text style={styles.sectionTitle}>Histórico de avaliações</Text>
            {gradesFor !== `${assignment.id}:${studentId}` && <Text style={styles.muted}>Carregando notas…</Text>}
            {gradesFor === `${assignment.id}:${studentId}` && grades.length === 0 && <Text style={styles.muted}>Nenhuma avaliação lançada para este aluno nesta disciplina.</Text>}
            {gradesFor === `${assignment.id}:${studentId}` && grades.map((grade) => (
              <View key={grade.id} style={styles.gradeRow}>
                <View style={styles.gradeCopy}>
                  <Text style={styles.gradeTitle}>
                    {assessmentOptions.find((option) => option.value === grade.assessment_type)?.label ?? grade.assessment_type}
                    {' · '}Período {grade.term}
                  </Text>
                  <Text style={styles.muted}>Peso {grade.weight} · {new Date(grade.created_at).toLocaleDateString()}</Text>
                </View>
                <Text style={styles.gradeScore}>{Number(grade.score).toFixed(2)}</Text>
              </View>
            ))}
          </View>
        ) : null}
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
  sectionTitle: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  option: { gap: 4, padding: 12, borderRadius: 10, backgroundColor: '#f1f5f9' },
  studentOption: { gap: 4, padding: 12, borderRadius: 10, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0' },
  optionSelected: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  optionTitle: { color: '#0f172a', fontWeight: '700' },
  optionMeta: { color: '#64748b', fontSize: 13 },
  optionTextSelected: { color: '#fff' },
  history: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  gradeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  gradeCopy: { flex: 1, gap: 4 },
  gradeTitle: { color: '#0f172a', fontWeight: '700' },
  gradeScore: { color: '#1d4ed8', fontSize: 20, fontWeight: '800' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
});
