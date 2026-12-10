import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type TeachingAssignment = Database['public']['Tables']['teaching_assignments']['Row'];
type Teacher = Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'school_id' | 'full_name' | 'active'>;
type SchoolClass = Pick<Database['public']['Tables']['classes']['Row'], 'id' | 'school_id' | 'name' | 'grade_level' | 'academic_year' | 'active'>;
type Subject = Pick<Database['public']['Tables']['subjects']['Row'], 'id' | 'school_id' | 'name' | 'code' | 'active'>;
type PickerOption = { id: string; label: string; detail?: string };

export default function TeachingAssignmentsScreen() {
  const styles = useThemedStyles(baseStyles);
  const role = useAuthStore((state) => state.profile?.role);
  const schoolId = useAuthStore((state) => state.profile?.school_id ?? null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [teacherId, setTeacherId] = useState('');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadData() {
      if (!schoolId) {
        setError('Associe esta conta a uma escola para gerir atribuições pedagógicas.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const [teacherResult, classResult, subjectResult, assignmentResult] = await Promise.all([
          getSupabase()
            .from('profiles')
            .select('id, school_id, full_name, active')
            .eq('school_id', schoolId)
            .eq('role', 'teacher')
            .order('full_name'),
          getSupabase()
            .from('classes')
            .select('id, school_id, name, grade_level, academic_year, active')
            .eq('school_id', schoolId)
            .order('academic_year', { ascending: false })
            .order('name'),
          getSupabase()
            .from('subjects')
            .select('id, school_id, name, code, active')
            .eq('school_id', schoolId)
            .order('name'),
          getSupabase()
            .from('teaching_assignments')
            .select('id, school_id, teacher_id, subject_id, class_id, created_at')
            .eq('school_id', schoolId)
            .order('created_at', { ascending: false }),
        ]);

        const failedQuery = [teacherResult, classResult, subjectResult, assignmentResult]
          .find((result) => result.error);
        if (failedQuery?.error) throw failedQuery.error;
        if (!active) return;

        setTeachers(teacherResult.data ?? []);
        setClasses(classResult.data ?? []);
        setSubjects(subjectResult.data ?? []);
        setAssignments(assignmentResult.data ?? []);
      } catch (loadError: unknown) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as atribuições pedagógicas.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadData();
    return () => { active = false; };
  }, [refreshKey, schoolId]);

  async function createAssignment() {
    setError(null);
    setNotice(null);
    if (!schoolId || !teacherId || !classId || !subjectId) {
      setError('Selecione um professor, uma turma e uma disciplina.');
      return;
    }
    if (assignments.some((item) => (
      item.teacher_id === teacherId
      && item.class_id === classId
      && item.subject_id === subjectId
    ))) {
      setError('Esta atribuição já existe para o professor, a turma e a disciplina selecionados.');
      return;
    }

    setSaving(true);
    try {
      const { error: insertError } = await getSupabase()
        .from('teaching_assignments')
        .insert({
          school_id: schoolId,
          teacher_id: teacherId,
          class_id: classId,
          subject_id: subjectId,
        });
      if (insertError) {
        setError(insertError.code === '23505'
          ? 'Esta atribuição já existe.'
          : insertError.message);
        return;
      }

      setTeacherId('');
      setClassId('');
      setSubjectId('');
      setNotice('Atribuição pedagógica cadastrada.');
      setRefreshKey((key) => key + 1);
    } catch (insertError: unknown) {
      setError(insertError instanceof Error ? insertError.message : 'Falha ao cadastrar a atribuição.');
    } finally {
      setSaving(false);
    }
  }

  async function removeAssignment(assignment: TeachingAssignment) {
    setError(null);
    setNotice(null);
    setRemovingId(assignment.id);
    try {
      const { data, error: deleteError } = await getSupabase()
        .from('teaching_assignments')
        .delete()
        .eq('id', assignment.id)
        .eq('school_id', assignment.school_id)
        .select('id')
        .maybeSingle();
      if (deleteError) {
        setError(deleteError.message);
        return;
      }
      if (!data) {
        setError('A atribuição não foi encontrada ou já foi removida.');
        return;
      }

      setConfirmRemoveId(null);
      setNotice('Atribuição removida. As notas e frequências registadas foram mantidas.');
      setRefreshKey((key) => key + 1);
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : 'Falha ao remover a atribuição.');
    } finally {
      setRemovingId(null);
    }
  }

  const teacherOptions = teachers
    .filter((teacher) => teacher.active)
    .map((teacher) => ({ id: teacher.id, label: teacher.full_name }));
  const classOptions = classes
    .filter((schoolClass) => schoolClass.active)
    .map((schoolClass) => ({
      id: schoolClass.id,
      label: schoolClass.name,
      detail: `${schoolClass.grade_level} · ${schoolClass.academic_year}`,
    }));
  const subjectOptions = subjects
    .filter((subject) => subject.active)
    .map((subject) => ({
      id: subject.id,
      label: subject.name,
      detail: subject.code ?? undefined,
    }));
  const teacherById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  const classById = new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass]));
  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));

  return (
    <Can role={['admin']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Atribuições pedagógicas</Text>
          <Text style={styles.subtitle}>
            Associe cada professor às turmas e disciplinas em que leciona. Estas atribuições habilitam o lançamento de notas e frequência.
          </Text>
        </View>

        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova atribuição</Text>
          <AssignmentPicker
            label="Professor"
            placeholder="Pesquisar professores"
            emptyLabel="Nenhum professor ativo encontrado."
            options={teacherOptions}
            value={teacherId}
            onChange={setTeacherId}
          />
          <AssignmentPicker
            label="Turma"
            placeholder="Pesquisar turmas"
            emptyLabel="Nenhuma turma ativa encontrada."
            options={classOptions}
            value={classId}
            onChange={setClassId}
          />
          <AssignmentPicker
            label="Disciplina"
            placeholder="Pesquisar disciplinas"
            emptyLabel="Nenhuma disciplina ativa encontrada."
            options={subjectOptions}
            value={subjectId}
            onChange={setSubjectId}
          />
          <PrimaryButton
            label="Cadastrar atribuição"
            loading={saving}
            disabled={!teacherOptions.length || !classOptions.length || !subjectOptions.length}
            onPress={() => { void createAssignment(); }}
          />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Atribuições cadastradas</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}
          >
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {loading && <Text style={styles.muted}>Carregando atribuições…</Text>}
        {!loading && assignments.length === 0 && (
          <Text style={styles.empty}>Nenhuma atribuição pedagógica cadastrada.</Text>
        )}
        {assignments.map((assignment) => {
          const teacher = teacherById.get(assignment.teacher_id);
          const schoolClass = classById.get(assignment.class_id);
          const subject = subjectById.get(assignment.subject_id);
          const confirming = confirmRemoveId === assignment.id;

          return (
            <View key={assignment.id} style={styles.assignmentCard}>
              <View style={styles.assignmentCopy}>
                <Text style={styles.assignmentTitle}>{teacher?.full_name ?? 'Professor não encontrado'}</Text>
                <Text style={styles.muted}>
                  {schoolClass?.name ?? 'Turma não encontrada'} · {subject?.name ?? 'Disciplina não encontrada'}
                </Text>
              </View>
              {confirming ? (
                <View style={styles.removeActions}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={removingId === assignment.id}
                    onPress={() => { void removeAssignment(assignment); }}
                    style={styles.removeButton}
                  >
                    <Text style={styles.removeText}>
                      {removingId === assignment.id ? 'Removendo…' : 'Confirmar remoção'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={removingId === assignment.id}
                    onPress={() => setConfirmRemoveId(null)}
                    style={styles.itemAction}
                  >
                    <Text style={styles.refresh}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setConfirmRemoveId(assignment.id)}
                  style={styles.itemAction}
                >
                  <Text style={styles.removeText}>Remover</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </ScrollView>
    </Can>
  );
}

function AssignmentPicker({
  label,
  placeholder,
  emptyLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  emptyLabel: string;
  options: PickerOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const styles = useThemedStyles(baseStyles);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.id === value);
  const filteredOptions = options
    .filter((option) => `${option.label} ${option.detail ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .slice(0, 6);

  return (
    <View style={styles.picker}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <TextField label={placeholder} value={query} onChangeText={setQuery} />
      {selected && <Text style={styles.selectedLabel}>Selecionado: {selected.label}</Text>}
      {!options.length ? (
        <Text style={styles.muted}>{emptyLabel}</Text>
      ) : !filteredOptions.length ? (
        <Text style={styles.muted}>Nenhum resultado para esta pesquisa.</Text>
      ) : (
        <View style={styles.options}>
          {filteredOptions.map((option) => {
            const isSelected = option.id === value;
            return (
              <TouchableOpacity
                key={option.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => onChange(option.id)}
                style={[styles.option, isSelected && styles.optionSelected]}
              >
                <Text style={[styles.optionLabel, isSelected && styles.optionLabelSelected]}>{option.label}</Text>
                {option.detail && (
                  <Text style={[styles.optionDetail, isSelected && styles.optionLabelSelected]}>{option.detail}</Text>
                )}
              </TouchableOpacity>
            );
          })}
          {options.length > filteredOptions.length && (
            <Text style={styles.muted}>Se não encontrar, refine a pesquisa para ver outras opções.</Text>
          )}
        </View>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 15, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  picker: { gap: 8 },
  pickerLabel: { color: '#334155', fontSize: 14, fontWeight: '700' },
  selectedLabel: { color: '#1d4ed8', fontSize: 14, fontWeight: '600' },
  options: { gap: 7 },
  option: { padding: 10, borderRadius: 9, backgroundColor: '#f1f5f9' },
  optionSelected: { backgroundColor: '#2563eb' },
  optionLabel: { color: '#0f172a', fontWeight: '600' },
  optionDetail: { color: '#64748b', fontSize: 12, marginTop: 2 },
  optionLabelSelected: { color: '#fff' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  assignmentCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 14, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  assignmentCopy: { flex: 1, gap: 4 },
  assignmentTitle: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  removeActions: { alignItems: 'flex-end', gap: 8 },
  removeButton: { padding: 8 },
  removeText: { color: '#b91c1c', fontWeight: '700' },
  itemAction: { padding: 8 },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
});
