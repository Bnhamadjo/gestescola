import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { formatClassShift } from '@/lib/classShifts';
import { buildTableDocument, escapeHtml, exportPdfFile } from '@/lib/exports';
import { getSupabase } from '@/lib/supabase';
import { enrollmentSchema, studentSchema, userSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Student = Database['public']['Tables']['students']['Row'];
type SchoolClass = Database['public']['Tables']['classes']['Row'];
type Enrollment = Database['public']['Tables']['enrollments']['Row'];
type EnrollmentListItem = Enrollment & { studentName: string; studentNumber: string; className: string };
type StudentDraft = {
  full_name: string;
  preferred_name: string;
  email: string;
  gender: string;
  birth_date: string;
  birth_place: string;
  nationality: string;
  identity_document: string;
  address: string;
  city: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  guardian_email: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  previous_school: string;
  notes: string;
};

const emptyStudentDraft: StudentDraft = {
  full_name: '',
  preferred_name: '',
  email: '',
  gender: '',
  birth_date: '',
  birth_place: '',
  nationality: '',
  identity_document: '',
  address: '',
  city: '',
  guardian_name: '',
  guardian_relationship: '',
  guardian_phone: '',
  guardian_email: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  previous_school: '',
  notes: '',
};

const studentModes = [
  { value: 'new', label: 'Novo aluno' },
  { value: 'existing', label: 'Aluno já cadastrado' },
] as const;

export default function EnrollmentsScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const role = profile?.role;
  const schoolId = profile?.school_id ?? null;
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentListItem[]>([]);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [draft, setDraft] = useState<StudentDraft>(emptyStudentDraft);
  const [studentSearch, setStudentSearch] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [documentSearch, setDocumentSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [documentStudentId, setDocumentStudentId] = useState('');
  const [classId, setClassId] = useState('');
  const [enrollmentDate, setEnrollmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [historyTitle, setHistoryTitle] = useState('');
  const [historyDescription, setHistoryDescription] = useState('');
  const [historyDate, setHistoryDate] = useState(new Date().toISOString().slice(0, 10));
  const [accountEmail, setAccountEmail] = useState('');
  const [schoolName, setSchoolName] = useState('Escola');
  const [loading, setLoading] = useState(Boolean(schoolId));
  const [saving, setSaving] = useState(false);
  const [linkingAccount, setLinkingAccount] = useState(false);
  const [documentAction, setDocumentAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const filteredStudents = useMemo(() => {
    const search = studentSearch.trim().toLocaleLowerCase();
    return students
      .filter((student) => !search
        || student.full_name.toLocaleLowerCase().includes(search)
        || student.student_number.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [studentSearch, students]);

  const filteredDocumentStudents = useMemo(() => {
    const search = documentSearch.trim().toLocaleLowerCase();
    return students
      .filter((student) => !search
        || student.full_name.toLocaleLowerCase().includes(search)
        || student.student_number.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [documentSearch, students]);

  const filteredClasses = useMemo(() => {
    const search = classSearch.trim().toLocaleLowerCase();
    return classes
      .filter((item) => !search || item.name.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [classSearch, classes]);

  const selectedDocumentStudent = students.find((student) => student.id === documentStudentId) ?? null;
  const schoolError = !schoolId ? 'Associe esta conta a uma escola antes de gerir matrículas.' : null;

  useEffect(() => {
    if (!schoolId) return;

    const currentSchoolId = schoolId;
    let active = true;
    async function loadOptions() {
      const [studentResult, classResult, schoolResult, dateResult] = await Promise.all([
        getSupabase().from('students')
          .select('id, school_id, profile_id, student_number, full_name, preferred_name, email, gender, birth_date, birth_place, nationality, identity_document, address, city, guardian_name, guardian_relationship, guardian_phone, guardian_email, emergency_contact_name, emergency_contact_phone, previous_school, admission_date, notes, active, created_at, updated_at')
          .eq('school_id', currentSchoolId).eq('active', true).order('full_name'),
        getSupabase().from('classes')
          .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
          .eq('school_id', currentSchoolId).eq('active', true).order('name'),
        getSupabase().from('schools').select('name').eq('id', currentSchoolId).maybeSingle(),
        getSupabase().rpc('gestescola_current_date'),
      ]);
      if (studentResult.error) throw studentResult.error;
      if (classResult.error) throw classResult.error;
      if (schoolResult.error) throw schoolResult.error;
      if (dateResult.error) throw dateResult.error;
      if (!active) return;
      setStudents(studentResult.data ?? []);
      setClasses(classResult.data ?? []);
      setSchoolName(schoolResult.data?.name ?? 'Escola');
      if (dateResult.data) {
        setEnrollmentDate(dateResult.data);
        setHistoryDate(dateResult.data);
      }
      setError(null);
    }

    void loadOptions()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar alunos e turmas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [schoolId, refreshKey]);

  useEffect(() => {
    if (!schoolId) return;
    const currentSchoolId = schoolId;
    let active = true;
    async function loadEnrollments() {
      const { data, error: queryError } = await getSupabase()
        .from('enrollments')
        .select('id, school_id, student_id, class_id, enrollment_date, status, created_at')
        .eq('school_id', currentSchoolId)
        .order('enrollment_date', { ascending: false });
      if (queryError) throw queryError;
      if (!data?.length) {
        if (active) setEnrollments([]);
        return;
      }

      const studentIds = [...new Set(data.map((row) => row.student_id))];
      const classIds = [...new Set(data.map((row) => row.class_id))];
      const [studentResult, classResult] = await Promise.all([
        getSupabase().from('students').select('id, student_number, full_name').in('id', studentIds),
        getSupabase().from('classes').select('id, name').in('id', classIds),
      ]);
      if (studentResult.error) throw studentResult.error;
      if (classResult.error) throw classResult.error;
      if (!active) return;
      const studentById = new Map((studentResult.data ?? []).map((item) => [item.id, item]));
      const classById = new Map((classResult.data ?? []).map((item) => [item.id, item.name]));
      setEnrollments(data.map((row) => ({
        ...row,
        studentName: studentById.get(row.student_id)?.full_name ?? 'Aluno indisponível',
        studentNumber: studentById.get(row.student_id)?.student_number ?? '—',
        className: classById.get(row.class_id) ?? 'Turma indisponível',
      })));
    }

    void loadEnrollments()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar matrículas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [schoolId, refreshKey]);

  function updateDraft(field: keyof StudentDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function saveEnrollment() {
    setError(null);
    setNotice(null);
    const dateIsValid = /^\d{4}-\d{2}-\d{2}$/.test(enrollmentDate);
    if (!classId || !dateIsValid) {
      setError('Selecione uma turma e informe a data de matrícula no formato AAAA-MM-DD.');
      return;
    }

    if (mode === 'existing') {
      const parsed = enrollmentSchema.safeParse({
        student_id: studentId,
        class_id: classId,
        enrollment_date: enrollmentDate,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Selecione um aluno e uma turma.');
        return;
      }
    } else {
      const parsed = studentSchema.safeParse(draft);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Confira os dados do aluno.');
        return;
      }
      if (!schoolId) {
        setError('Esta conta não está associada a uma escola.');
        return;
      }
    }

    setSaving(true);
    try {
      const result = mode === 'new'
        ? await getSupabase().rpc('gestescola_register_student', {
          p_class_id: classId,
          p_enrollment_date: enrollmentDate,
          p_student: studentSchema.parse(draft),
        })
        : await getSupabase().rpc('gestescola_enroll_existing_student', {
          p_student_id: studentId,
          p_class_id: classId,
          p_enrollment_date: enrollmentDate,
        });
      if (result.error) throw result.error;

      setNotice(mode === 'new'
        ? 'Aluno cadastrado, número estudantil atribuído e matrícula criada.'
        : 'Matrícula criada e adicionada ao histórico do aluno.');
      setDraft(emptyStudentDraft);
      setStudentId('');
      setStudentSearch('');
      setClassId('');
      setClassSearch('');
      setEnrollmentDate(new Date().toISOString().slice(0, 10));
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao guardar a matrícula do aluno.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(enrollment: EnrollmentListItem) {
    setError(null);
    setNotice(null);
    const { error: updateError } = await getSupabase().rpc('gestescola_deactivate_enrollment', {
      p_enrollment_id: enrollment.id,
    });
    if (updateError) setError(updateError.message);
    else {
      setNotice('Matrícula desativada e registada no histórico do aluno.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    }
  }

  async function addHistoryNote() {
    setError(null);
    setNotice(null);
    if (!selectedDocumentStudent) {
      setError('Selecione o aluno a quem deseja adicionar o registo.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(historyDate) || historyTitle.trim().length < 2) {
      setError('Informe uma data válida e um título com pelo menos 2 caracteres.');
      return;
    }

    setSaving(true);
    try {
      const { error: historyError } = await getSupabase().rpc('gestescola_add_student_history', {
        p_student_id: selectedDocumentStudent.id,
        p_event_date: historyDate,
        p_title: historyTitle.trim(),
        p_description: historyDescription.trim(),
      });
      if (historyError) throw historyError;
      setHistoryTitle('');
      setHistoryDescription('');
      setNotice('Registo adicionado ao histórico do aluno.');
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao registar o histórico do aluno.');
    } finally {
      setSaving(false);
    }
  }

  async function inviteStudentAccount() {
    setError(null);
    setNotice(null);
    if (!selectedDocumentStudent || !schoolId) {
      setError('Selecione uma ficha e uma escola antes de enviar o convite.');
      return;
    }
    const parsed = userSchema.safeParse({
      email: accountEmail.trim().toLowerCase(),
      full_name: selectedDocumentStudent.full_name,
      role: 'student',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Informe um e-mail válido para a conta do aluno.');
      return;
    }

    setLinkingAccount(true);
    try {
      const { data, error: inviteError } = await getSupabase().functions.invoke('gestescola-send-invite', {
        body: {
          ...parsed.data,
          school_id: schoolId,
          student_id: selectedDocumentStudent.id,
        },
      });
      if (inviteError) throw inviteError;
      setNotice(data?.message ?? 'Convite enviado e ficha do aluno vinculada.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (inviteError: unknown) {
      setError(inviteError instanceof Error ? inviteError.message : 'Falha ao vincular a conta do aluno.');
    } finally {
      setLinkingAccount(false);
    }
  }

  async function exportStudentCard(student: Student) {
    setError(null);
    setNotice(null);
    setDocumentAction(`${student.id}:card`);
    try {
      const currentClass = enrollments.find((item) => item.student_id === student.id && item.status === 'active')?.className;
      const html = `<!doctype html>
<html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cartão estudantil ${escapeHtml(student.student_number)}</title>
<style>
body{font-family:Arial,sans-serif;background:#f1f5f9;color:#0f172a;margin:24px}
.card{max-width:680px;margin:40px auto;background:#fff;border:2px solid #1d4ed8;border-radius:20px;overflow:hidden}
.top{background:#1d4ed8;color:#fff;padding:22px 26px}.top small{letter-spacing:2px;font-weight:bold}
.body{padding:26px}.name{font-size:28px;font-weight:bold;margin:0 0 8px}.number{font-size:19px;color:#1d4ed8;font-weight:bold}
.meta{border-top:1px solid #e2e8f0;padding-top:16px;margin-top:18px;line-height:1.7}
@media print{body{background:#fff;margin:0}.card{margin:0 auto;break-inside:avoid}}
</style></head><body><main class="card">
<header class="top"><small>${escapeHtml(schoolName.toLocaleUpperCase())}</small><h2>Cartão estudantil</h2></header>
<section class="body"><p class="name">${escapeHtml(student.full_name)}</p>
<p class="number">${escapeHtml(student.student_number)}</p>
<div class="meta"><div><strong>Turma:</strong> ${escapeHtml(currentClass ?? 'Sem matrícula ativa')}</div>
<div><strong>Admissão:</strong> ${escapeHtml(student.admission_date)}</div>
<div><strong>Data de nascimento:</strong> ${escapeHtml(student.birth_date ?? 'Não informada')}</div></div>
</section></main></body></html>`;
      await exportPdfFile(html, `cartao-${student.student_number}`);
      setNotice(`Cartão estudantil de ${student.full_name} preparado.`);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao gerar o cartão estudantil.');
    } finally {
      setDocumentAction(null);
    }
  }

  async function exportStudentReport(student: Student) {
    setError(null);
    setNotice(null);
    setDocumentAction(`${student.id}:report`);
    try {
      const [historyResult, enrollmentResult] = await Promise.all([
        getSupabase().from('student_history')
          .select('id, event_type, event_date, title, description, class_id')
          .eq('student_id', student.id)
          .order('event_date', { ascending: false })
          .limit(200),
        getSupabase().from('enrollments')
          .select('id, class_id, enrollment_date, status')
          .eq('student_id', student.id)
          .order('enrollment_date', { ascending: false }),
      ]);
      if (historyResult.error) throw historyResult.error;
      if (enrollmentResult.error) throw enrollmentResult.error;
      const academicResult = role === 'admin'
        ? await Promise.all([
          getSupabase().from('gestescola_student_term_averages')
            .select('subject_id, term, weighted_average')
            .eq('student_id', student.id)
            .order('term'),
          getSupabase().from('gestescola_student_attendance_pct')
            .select('class_id, attendance_pct')
            .eq('student_id', student.id),
        ])
        : null;
      if (academicResult?.[0].error) throw academicResult[0].error;
      if (academicResult?.[1].error) throw academicResult[1].error;
      const classIds = [...new Set([
        ...(historyResult.data ?? []).map((item) => item.class_id).filter((id): id is string => Boolean(id)),
        ...(enrollmentResult.data ?? []).map((item) => item.class_id),
        ...(academicResult?.[1].data ?? []).map((item) => item.class_id),
      ])];
      const classResult = classIds.length
        ? await getSupabase().from('classes').select('id, name').in('id', classIds)
        : { data: [], error: null };
      if (classResult.error) throw classResult.error;
      const classNames = new Map((classResult.data ?? []).map((item) => [item.id, item.name]));
      const subjectIds = [...new Set((academicResult?.[0].data ?? []).map((item) => item.subject_id))];
      const subjectResult = subjectIds.length
        ? await getSupabase().from('subjects').select('id, name').in('id', subjectIds)
        : { data: [], error: null };
      if (subjectResult.error) throw subjectResult.error;
      const subjectNames = new Map((subjectResult.data ?? []).map((item) => [item.id, item.name]));

      const rows: (string | number)[][] = [
        ['Identificação', 'Nº estudantil', student.student_number, ''],
        ['Dados pessoais', 'Nome completo', student.full_name, ''],
        ['Dados pessoais', 'Nome preferido', student.preferred_name ?? '', ''],
        ['Dados pessoais', 'Data de nascimento', student.birth_date ?? '', student.birth_place ?? ''],
        ['Dados pessoais', 'Género / nacionalidade', student.gender ?? '', student.nationality ?? ''],
        ['Identificação', 'Documento', student.identity_document ?? '', ''],
        ['Contactos', 'Morada', student.address ?? '', student.city ?? ''],
        ['Responsável', student.guardian_name ?? '', student.guardian_relationship ?? '', student.guardian_phone ?? ''],
        ['Responsável', 'E-mail', student.guardian_email ?? '', ''],
        ['Emergência', student.emergency_contact_name ?? '', student.emergency_contact_phone ?? '', ''],
        ['Percurso escolar', 'Escola anterior', student.previous_school ?? '', ''],
        ['Admissão', 'Data de entrada', student.admission_date, ''],
        ...(enrollmentResult.data ?? []).map((item) => [
          'Matrícula',
          item.enrollment_date,
          classNames.get(item.class_id) ?? 'Turma',
          item.status === 'active' ? 'Ativa' : item.status === 'transferred' ? 'Transferida' : 'Inativa',
        ]),
        ...(historyResult.data ?? []).map((item) => [
          'Histórico',
          item.event_date,
          item.title,
          [item.description, item.class_id ? `Turma: ${classNames.get(item.class_id) ?? 'Turma'}` : '']
            .filter(Boolean).join(' · '),
        ]),
        ...(academicResult?.[0].data ?? []).map((item) => [
          'Média académica',
          `Período ${item.term}`,
          subjectNames.get(item.subject_id) ?? 'Disciplina',
          Number(item.weighted_average).toFixed(2),
        ]),
        ...(academicResult?.[1].data ?? []).map((item) => [
          'Frequência',
          '',
          classNames.get(item.class_id) ?? 'Turma',
          item.attendance_pct === null ? 'Sem registos válidos' : `${Number(item.attendance_pct).toFixed(1)}%`,
        ]),
      ];
      if (student.notes) rows.push(['Observações', '', student.notes, '']);

      const html = buildTableDocument(
        `${schoolName} — Ficha e histórico do aluno`,
        `${student.full_name} · ${student.student_number}`,
        ['Secção', 'Data / campo', 'Registo', 'Detalhes'],
        rows,
      );
      await exportPdfFile(html, `relatorio-${student.student_number}`);
      setNotice(`Ficha e histórico de ${student.full_name} preparados.`);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao gerar o relatório do aluno.');
    } finally {
      setDocumentAction(null);
    }
  }

  return (
    <Can role={['admin', 'secretary']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Matrículas e fichas</Text>
          <Text style={styles.subtitle}>Registe os dados do aluno, crie a matrícula e mantenha o histórico ligado ao seu número estudantil.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova matrícula</Text>
          <ChoiceChips label="Cadastro" value={mode} options={studentModes} onChange={setMode} />
          {mode === 'existing' ? (
            <>
              <TextField label="Buscar aluno por nome ou número" value={studentSearch} onChangeText={setStudentSearch} placeholder="Nome ou ALU-…" />
              {filteredStudents.map((student) => (
                <TouchableOpacity
                  key={student.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: studentId === student.id }}
                  onPress={() => setStudentId(student.id)}
                  style={[styles.option, studentId === student.id && styles.optionSelected]}
                >
                  <Text style={[styles.optionText, studentId === student.id && styles.optionTextSelected]}>
                    {student.full_name} · {student.student_number}
                  </Text>
                </TouchableOpacity>
              ))}
            </>
          ) : (
            <>
              <Text style={styles.sectionTitle}>Dados pessoais</Text>
              <TextField label="Nome completo *" value={draft.full_name} onChangeText={(value) => updateDraft('full_name', value)} placeholder="Nome legal completo" />
              <TextField label="Nome preferido" value={draft.preferred_name} onChangeText={(value) => updateDraft('preferred_name', value)} placeholder="Como prefere ser chamado" />
              <TextField label="Data de nascimento" value={draft.birth_date} onChangeText={(value) => updateDraft('birth_date', value)} placeholder="AAAA-MM-DD" />
              <TextField label="Género" value={draft.gender} onChangeText={(value) => updateDraft('gender', value)} placeholder="Opcional" />
              <TextField label="Local de nascimento" value={draft.birth_place} onChangeText={(value) => updateDraft('birth_place', value)} placeholder="Cidade / região" />
              <TextField label="Nacionalidade" value={draft.nationality} onChangeText={(value) => updateDraft('nationality', value)} placeholder="Opcional" />
              <TextField label="Documento de identificação" value={draft.identity_document} onChangeText={(value) => updateDraft('identity_document', value)} placeholder="Número ou referência" />

              <Text style={styles.sectionTitle}>Contactos e endereço</Text>
              <TextField label="E-mail do aluno (opcional)" value={draft.email} onChangeText={(value) => updateDraft('email', value)} placeholder="Não é necessário para criar conta" keyboardType="email-address" />
              <TextField label="Morada" value={draft.address} onChangeText={(value) => updateDraft('address', value)} placeholder="Rua, bairro, referência" multiline />
              <TextField label="Cidade" value={draft.city} onChangeText={(value) => updateDraft('city', value)} placeholder="Cidade" />

              <Text style={styles.sectionTitle}>Responsável e emergência</Text>
              <TextField label="Nome do responsável" value={draft.guardian_name} onChangeText={(value) => updateDraft('guardian_name', value)} placeholder="Nome completo" />
              <TextField label="Parentesco / vínculo" value={draft.guardian_relationship} onChangeText={(value) => updateDraft('guardian_relationship', value)} placeholder="Mãe, pai, tutor…" />
              <TextField label="Telefone do responsável" value={draft.guardian_phone} onChangeText={(value) => updateDraft('guardian_phone', value)} placeholder="+245 …" keyboardType="phone-pad" />
              <TextField label="E-mail do responsável" value={draft.guardian_email} onChangeText={(value) => updateDraft('guardian_email', value)} placeholder="Opcional" keyboardType="email-address" />
              <TextField label="Contacto de emergência" value={draft.emergency_contact_name} onChangeText={(value) => updateDraft('emergency_contact_name', value)} placeholder="Nome de outra pessoa a contactar" />
              <TextField label="Telefone de emergência" value={draft.emergency_contact_phone} onChangeText={(value) => updateDraft('emergency_contact_phone', value)} placeholder="+245 …" keyboardType="phone-pad" />

              <Text style={styles.sectionTitle}>Percurso escolar</Text>
              <TextField label="Escola anterior" value={draft.previous_school} onChangeText={(value) => updateDraft('previous_school', value)} placeholder="Opcional" />
              <TextField label="Observações administrativas" value={draft.notes} onChangeText={(value) => updateDraft('notes', value)} placeholder="Notas pertinentes ao cadastro" multiline />
            </>
          )}

          <TextField label="Buscar turma" value={classSearch} onChangeText={setClassSearch} placeholder="Digite o nome da turma" />
          {filteredClasses.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: classId === item.id }}
              onPress={() => setClassId(item.id)}
              style={[styles.option, classId === item.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, classId === item.id && styles.optionTextSelected]}>
                {item.name} · {item.academic_year} · {formatClassShift(item.shift)}
              </Text>
            </TouchableOpacity>
          ))}
          <TextField label="Data de matrícula" value={enrollmentDate} onChangeText={setEnrollmentDate} placeholder="AAAA-MM-DD" />
          {(error || schoolError) && <InlineMessage>{error ?? schoolError}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          {classes.length === 0 && <Text style={styles.muted}>Cadastre turmas antes de criar matrículas.</Text>}
          <PrimaryButton
            label={mode === 'new' ? 'Cadastrar aluno e matricular' : 'Ativar matrícula'}
            loading={saving}
            onPress={() => { void saveEnrollment(); }}
          />
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Cartão, relatório e histórico</Text>
          <TextField label="Buscar aluno" value={documentSearch} onChangeText={setDocumentSearch} placeholder="Nome ou número estudantil" />
          {filteredDocumentStudents.map((student) => (
            <TouchableOpacity
              key={student.id}
              accessibilityRole="button"
              accessibilityState={{ selected: documentStudentId === student.id }}
              onPress={() => {
                setDocumentStudentId(student.id);
                setAccountEmail(student.email ?? '');
              }}
              style={[styles.option, documentStudentId === student.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, documentStudentId === student.id && styles.optionTextSelected]}>
                {student.full_name} · {student.student_number}
              </Text>
            </TouchableOpacity>
          ))}
          {selectedDocumentStudent && (
            <View style={styles.documentActions}>
              {selectedDocumentStudent.profile_id ? (
                <Text style={styles.muted}>Conta de acesso vinculada a esta ficha.</Text>
              ) : (
                <>
                  <Text style={styles.sectionTitle}>Vincular conta de acesso (opcional)</Text>
                  <TextField label="E-mail do aluno" value={accountEmail} onChangeText={setAccountEmail} placeholder="aluno@exemplo.com" keyboardType="email-address" />
                  <PrimaryButton
                    label={linkingAccount ? 'A enviar convite…' : 'Enviar convite e vincular conta'}
                    loading={linkingAccount}
                    disabled={role !== 'admin' && role !== 'secretary'}
                    onPress={() => { void inviteStudentAccount(); }}
                  />
                </>
              )}
              <PrimaryButton
                label={documentAction === `${selectedDocumentStudent.id}:card` ? 'A preparar cartão…' : 'Gerar cartão PDF'}
                loading={documentAction === `${selectedDocumentStudent.id}:card`}
                disabled={documentAction !== null}
                onPress={() => { void exportStudentCard(selectedDocumentStudent); }}
              />
              <PrimaryButton
                label={documentAction === `${selectedDocumentStudent.id}:report` ? 'A preparar relatório…' : 'Gerar ficha e histórico PDF'}
                loading={documentAction === `${selectedDocumentStudent.id}:report`}
                disabled={documentAction !== null}
                onPress={() => { void exportStudentReport(selectedDocumentStudent); }}
              />
              <Text style={styles.sectionTitle}>Adicionar registo ao histórico</Text>
              <TextField label="Data" value={historyDate} onChangeText={setHistoryDate} placeholder="AAAA-MM-DD" />
              <TextField label="Título" value={historyTitle} onChangeText={setHistoryTitle} placeholder="Ex.: transferência, reunião, observação" />
              <TextField label="Descrição" value={historyDescription} onChangeText={setHistoryDescription} placeholder="Detalhes do registo" multiline />
              <PrimaryButton label="Adicionar ao histórico" loading={saving} onPress={() => { void addHistoryNote(); }} />
            </View>
          )}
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
              <Text style={styles.muted}>{item.studentNumber} · {item.className} · {item.enrollment_date}</Text>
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
  sectionTitle: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  option: { padding: 11, borderRadius: 9, backgroundColor: '#f1f5f9' },
  optionSelected: { backgroundColor: '#2563eb' },
  optionText: { color: '#334155', fontSize: 14 },
  optionTextSelected: { color: '#fff', fontWeight: '700' },
  documentActions: { gap: 12, paddingTop: 8 },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  itemCopy: { flex: 1, gap: 4 },
  itemTitle: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  itemAction: { padding: 8 },
  muted: { color: '#64748b', fontSize: 14 },
  status: { fontSize: 12, fontWeight: '700' },
  active: { color: '#15803d' },
  inactive: { color: '#b45309' },
});
