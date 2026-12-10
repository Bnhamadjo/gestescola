import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import {
  getAttendanceRate,
  getWeightedGradeAverage,
  loadAcademicReportOptions,
  loadAcademicReportRows,
  type AcademicReportOptions,
  type AttendanceReportRow,
  type GradeReportRow,
} from '@/lib/academicReports';
import {
  buildTableDocument,
  exportExcelFile,
  exportPdfFile,
  type ExportRow,
} from '@/lib/exports';
import { formatDate, formatGradeLevel, formatScore } from '@/lib/formatters';
import { useAuthStore } from '@/store/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';
import type { Database } from '@/types/database';

type ClassRow = AcademicReportOptions['classes'][number];
type StudentRow = AcademicReportOptions['students'][number];
type SubjectRow = AcademicReportOptions['subjects'][number];
type ReportMode = 'grades' | 'attendance';
type ReportDimension = 'student' | 'class' | 'subject' | 'level';
type ReportGroup = {
  key: string;
  title: string;
  detail: string;
  recordCount: number;
  studentCount: number;
  average: number | null;
  attendanceRate: number | null;
  present: number;
  late: number;
  absent: number;
  justified: number;
};
type AttendanceStatus = Database['public']['Enums']['gestescola_attendance_status'];

const reportOptions = [
  { value: 'grades', label: 'Notas' },
  { value: 'attendance', label: 'Frequência' },
] as const;
const termOptions = [
  { value: 'all', label: 'Todos' },
  { value: '1', label: '1º período' },
  { value: '2', label: '2º período' },
  { value: '3', label: '3º período' },
  { value: '4', label: '4º período' },
] as const;
const dimensionOptions = [
  { value: 'student', label: 'Aluno' },
  { value: 'class', label: 'Turma' },
  { value: 'subject', label: 'Disciplina' },
  { value: 'level', label: 'Nível' },
] as const;
const assessmentLabels: Record<string, string> = {
  exam: 'Prova',
  quiz: 'Teste',
  assignment: 'Trabalho',
  project: 'Projeto',
};
const attendanceLabels: Record<AttendanceStatus, string> = {
  present: 'Presente',
  absent: 'Falta',
  late: 'Atraso',
  justified: 'Justificada',
};
const emptyGrades: GradeReportRow[] = [];
const emptyAttendance: AttendanceReportRow[] = [];

function normalizeText(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR');
}

function studentMatches(student: StudentRow | undefined, search: string) {
  if (!search) return true;
  const normalizedSearch = normalizeText(search);
  return student
    ? normalizeText(`${student.full_name} ${student.student_number}`).includes(normalizedSearch)
    : false;
}

function groupIdentity(
  dimension: ReportDimension,
  classId: string,
  subjectId: string | null,
  studentId: string,
  classes: ReadonlyMap<string, ClassRow>,
  subjects: ReadonlyMap<string, SubjectRow>,
  students: ReadonlyMap<string, StudentRow>,
) {
  const schoolClass = classes.get(classId);
  const student = students.get(studentId);
  if (dimension === 'student') {
    return {
      key: studentId,
      title: student?.full_name ?? 'Aluno sem nome disponível',
      detail: student?.student_number ? `Nº ${student.student_number}` : '',
    };
  }
  if (dimension === 'class') {
    return {
      key: classId,
      title: schoolClass?.name ?? 'Turma indisponível',
      detail: schoolClass
        ? `${formatGradeLevel(schoolClass.grade_level)} · ${schoolClass.academic_year}`
        : '',
    };
  }
  if (dimension === 'subject') {
    const subject = subjectId ? subjects.get(subjectId) : undefined;
    return {
      key: subjectId ?? 'no-subject',
      title: subject?.name ?? 'Sem disciplina',
      detail: subject?.code ?? '',
    };
  }
  const level = schoolClass ? String(schoolClass.grade_level) : 'indisponível';
  return {
    key: level,
    title: schoolClass ? formatGradeLevel(schoolClass.grade_level) : 'Nível indisponível',
    detail: 'Nível escolar',
  };
}

function buildGroups(
  mode: ReportMode,
  dimension: ReportDimension,
  grades: readonly GradeReportRow[],
  attendance: readonly AttendanceReportRow[],
  classes: ReadonlyMap<string, ClassRow>,
  subjects: ReadonlyMap<string, SubjectRow>,
  students: ReadonlyMap<string, StudentRow>,
): ReportGroup[] {
  const groups = new Map<string, {
    title: string;
    detail: string;
    grades: GradeReportRow[];
    attendance: AttendanceReportRow[];
  }>();
  const getGroup = (
    classId: string,
    subjectId: string | null,
    studentId: string,
  ) => {
    const identity = groupIdentity(dimension, classId, subjectId, studentId, classes, subjects, students);
    const group = groups.get(identity.key) ?? {
      title: identity.title,
      detail: identity.detail,
      grades: [],
      attendance: [],
    };
    groups.set(identity.key, group);
    return group;
  };

  if (mode === 'grades') {
    grades.forEach((row) => getGroup(row.class_id, row.subject_id, row.student_id).grades.push(row));
  } else {
    attendance.forEach((row) => getGroup(row.class_id, row.subject_id, row.student_id).attendance.push(row));
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      const gradeStudentIds = new Set(group.grades.map((row) => row.student_id));
      const attendanceStudentIds = new Set(group.attendance.map((row) => row.student_id));
      return {
        key,
        title: group.title,
        detail: group.detail,
        recordCount: mode === 'grades' ? group.grades.length : group.attendance.length,
        studentCount: mode === 'grades' ? gradeStudentIds.size : attendanceStudentIds.size,
        average: mode === 'grades' ? getWeightedGradeAverage(group.grades) : null,
        attendanceRate: mode === 'attendance' ? getAttendanceRate(group.attendance) : null,
        present: group.attendance.filter((row) => row.status === 'present').length,
        late: group.attendance.filter((row) => row.status === 'late').length,
        absent: group.attendance.filter((row) => row.status === 'absent').length,
        justified: group.attendance.filter((row) => row.status === 'justified').length,
      };
    })
    .sort((left, right) => left.title.localeCompare(right.title, 'pt-BR'));
}

function formatPercent(value: number | null) {
  return value === null ? '—' : `${value.toFixed(1).replace('.', ',')}%`;
}

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(value));
}

function buildExportRows(
  mode: ReportMode,
  grades: readonly GradeReportRow[],
  attendance: readonly AttendanceReportRow[],
  classes: ReadonlyMap<string, ClassRow>,
  subjects: ReadonlyMap<string, SubjectRow>,
  students: ReadonlyMap<string, StudentRow>,
): ExportRow[] {
  if (mode === 'grades') {
    return grades.map((row) => {
      const schoolClass = classes.get(row.class_id);
      const student = students.get(row.student_id);
      const subject = subjects.get(row.subject_id);
      return {
        Aluno: student?.full_name ?? 'Aluno sem nome disponível',
        'Nº do aluno': student?.student_number ?? '',
        Turma: schoolClass?.name ?? 'Turma indisponível',
        Nível: schoolClass ? formatGradeLevel(schoolClass.grade_level) : '',
        'Ano letivo': schoolClass?.academic_year ?? '',
        Disciplina: subject?.name ?? 'Disciplina indisponível',
        Período: row.term,
        Avaliação: assessmentLabels[row.assessment_type] ?? row.assessment_type,
        Nota: Number(row.score),
        Peso: Number(row.weight),
        'Data do lançamento': formatTimestamp(row.created_at),
      };
    });
  }
  return attendance.map((row) => {
    const schoolClass = classes.get(row.class_id);
    const student = students.get(row.student_id);
    const subject = row.subject_id ? subjects.get(row.subject_id) : undefined;
    return {
      Aluno: student?.full_name ?? 'Aluno sem nome disponível',
      'Nº do aluno': student?.student_number ?? '',
      Turma: schoolClass?.name ?? 'Turma indisponível',
      Nível: schoolClass ? formatGradeLevel(schoolClass.grade_level) : '',
      'Ano letivo': schoolClass?.academic_year ?? '',
      Disciplina: subject?.name ?? (row.subject_id ? 'Disciplina indisponível' : 'Sem disciplina'),
      Data: formatDate(row.date),
      Estado: attendanceLabels[row.status],
    };
  });
}

function AcademicReportsContent() {
  const profile = useAuthStore((state) => state.profile);
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [optionsState, setOptionsState] = useState<{
    key: string;
    options: AcademicReportOptions;
    error: string | null;
  } | null>(null);
  const [rowsState, setRowsState] = useState<{
    key: string;
    grades: GradeReportRow[];
    attendance: AttendanceReportRow[];
    error: string | null;
  } | null>(null);
  const [mode, setMode] = useState<ReportMode>('grades');
  const [dimension, setDimension] = useState<ReportDimension>('class');
  const [academicYear, setAcademicYear] = useState('all');
  const [term, setTerm] = useState('all');
  const [level, setLevel] = useState('all');
  const [classId, setClassId] = useState('all');
  const [subjectId, setSubjectId] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [exporting, setExporting] = useState<'pdf' | 'excel' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reportProfile = useMemo(
    () => profile && profile.id && profile.school_id
      ? { id: profile.id, school_id: profile.school_id, role: profile.role }
      : null,
    [profile],
  );
  const profileKey = reportProfile
    ? `${reportProfile.id}:${reportProfile.school_id}:${reportProfile.role}`
    : null;

  useEffect(() => {
    if (!reportProfile || !profileKey) return;

    let active = true;
    void loadAcademicReportOptions(reportProfile)
      .then((result) => {
        if (!active) return;
        const latestYear = Math.max(...result.classes.map((item) => item.academic_year));
        if (Number.isFinite(latestYear)) setAcademicYear(String(latestYear));
        setOptionsState({ key: profileKey, options: result, error: null });
      })
      .catch((loadError: unknown) => {
        if (active) {
          setOptionsState({
            key: profileKey,
            options: { classes: [], subjects: [], students: [], assignments: [] },
            error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar os filtros.',
          });
        }
      })

    return () => { active = false; };
  }, [profileKey, reportProfile]);

  const options = optionsState?.key === profileKey ? optionsState.options : null;
  const optionsError = optionsState?.key === profileKey ? optionsState.error : null;
  const loadingOptions = Boolean(profileKey && optionsState?.key !== profileKey);

  const classMap = useMemo(
    () => new Map((options?.classes ?? []).map((item) => [item.id, item])),
    [options],
  );
  const subjectMap = useMemo(
    () => new Map((options?.subjects ?? []).map((item) => [item.id, item])),
    [options],
  );
  const studentMap = useMemo(
    () => new Map((options?.students ?? []).map((item) => [item.id, item])),
    [options],
  );
  const yearOptions = useMemo(() => {
    const years = [...new Set((options?.classes ?? []).map((item) => item.academic_year))]
      .sort((left, right) => right - left);
    return [
      { value: 'all', label: 'Todos' },
      ...years.map((yearValue) => ({ value: String(yearValue), label: String(yearValue) })),
    ];
  }, [options]);
  const effectiveAcademicYear = yearOptions.some((item) => item.value === academicYear)
    ? academicYear
    : 'all';
  const yearClasses = useMemo(
    () => (options?.classes ?? []).filter(
      (item) => effectiveAcademicYear === 'all' || String(item.academic_year) === effectiveAcademicYear,
    ),
    [effectiveAcademicYear, options],
  );
  const levelOptions = useMemo(() => [
    { value: 'all', label: 'Todos' },
    ...[...new Set(yearClasses.map((item) => String(item.grade_level)))]
      .sort((left, right) => left.localeCompare(right, 'pt-BR', { numeric: true }))
      .map((value) => ({ value, label: formatGradeLevel(value) })),
  ], [yearClasses]);
  const effectiveLevel = levelOptions.some((item) => item.value === level) ? level : 'all';
  const availableClasses = useMemo(
    () => yearClasses.filter((item) => effectiveLevel === 'all' || String(item.grade_level) === effectiveLevel),
    [effectiveLevel, yearClasses],
  );
  const classOptions = useMemo(() => [
    { value: 'all', label: 'Todas' },
    ...availableClasses.map((item) => ({
      value: item.id,
      label: `${item.name} · ${item.academic_year}`,
    })),
  ], [availableClasses]);
  const subjectOptions = useMemo(() => [
    { value: 'all', label: 'Todas' },
    ...(options?.subjects ?? []).map((item) => ({ value: item.id, label: item.name })),
  ], [options]);
  const effectiveClassId = availableClasses.some((item) => item.id === classId) ? classId : 'all';
  const effectiveSubjectId = options?.subjects.some((item) => item.id === subjectId) ? subjectId : 'all';
  const classIds = useMemo(
    () => availableClasses
      .filter((item) => effectiveClassId === 'all' || item.id === effectiveClassId)
      .map((item) => item.id),
    [availableClasses, effectiveClassId],
  );
  const requestKey = useMemo(
    () => JSON.stringify([profileKey, classIds, effectiveSubjectId, term, refreshKey]),
    [classIds, effectiveSubjectId, profileKey, refreshKey, term],
  );

  useEffect(() => {
    if (!reportProfile || !options || classIds.length === 0) return;
    let active = true;
    void loadAcademicReportRows(reportProfile, options, {
      classIds,
      subjectId: effectiveSubjectId,
      term,
    })
      .then((result) => {
        if (active) {
          setRowsState({ key: requestKey, ...result, error: null });
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setRowsState({
            key: requestKey,
            grades: [],
            attendance: [],
            error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar os lançamentos.',
          });
        }
      })

    return () => { active = false; };
  }, [classIds, effectiveSubjectId, options, reportProfile, requestKey, term]);

  const currentRows = rowsState?.key === requestKey ? rowsState : null;
  const grades = currentRows?.grades ?? emptyGrades;
  const attendance = currentRows?.attendance ?? emptyAttendance;
  const rowsError = currentRows?.error ?? null;
  const loadingRows = Boolean(options && classIds.length > 0 && !currentRows);
  const error = optionsError ?? rowsError ?? exportError;

  const filteredGrades = useMemo(
    () => grades.filter((row) => studentMatches(studentMap.get(row.student_id), studentSearch)),
    [grades, studentMap, studentSearch],
  );
  const filteredAttendance = useMemo(
    () => attendance.filter((row) => studentMatches(studentMap.get(row.student_id), studentSearch)),
    [attendance, studentMap, studentSearch],
  );
  const groups = useMemo(
    () => buildGroups(
      mode,
      dimension,
      mode === 'grades' ? filteredGrades : [],
      mode === 'attendance' ? filteredAttendance : [],
      classMap,
      subjectMap,
      studentMap,
    ),
    [classMap, dimension, filteredAttendance, filteredGrades, mode, studentMap, subjectMap],
  );
  const gradeAverage = getWeightedGradeAverage(filteredGrades);
  const attendanceRate = getAttendanceRate(filteredAttendance);
  const attendanceCounts = {
    present: filteredAttendance.filter((row) => row.status === 'present').length,
    late: filteredAttendance.filter((row) => row.status === 'late').length,
    absent: filteredAttendance.filter((row) => row.status === 'absent').length,
    justified: filteredAttendance.filter((row) => row.status === 'justified').length,
  };
  const selectedYearLabel = effectiveAcademicYear === 'all' ? 'Todos os anos letivos' : `Ano letivo ${effectiveAcademicYear}`;
  const selectedTermLabel = term === 'all' ? 'Todos os períodos' : `${term}º período`;
  const reportTitle = mode === 'grades' ? 'Relatório de notas' : 'Relatório de frequência';
  const reportSubtitle = mode === 'grades'
    ? `${selectedYearLabel} · ${selectedTermLabel} · ${filteredGrades.length} avaliações · média ponderada ${gradeAverage === null ? '—' : `${formatScore(gradeAverage)}/20`}`
    : `${selectedYearLabel} · ${filteredAttendance.length} registos · frequência ${formatPercent(attendanceRate)} · presença + meio crédito por atraso; faltas justificadas excluídas do cálculo`;

  async function exportReport(format: 'pdf' | 'excel') {
    setExportError(null);
    setNotice(null);
    setExporting(format);
    try {
      const rows = buildExportRows(
        mode,
        filteredGrades,
        filteredAttendance,
        classMap,
        subjectMap,
        studentMap,
      );
      if (rows.length === 0) {
        setNotice('Não há lançamentos com os filtros selecionados para exportar.');
        return;
      }

      if (format === 'excel') {
        await exportExcelFile(rows, `relatorio-${mode}`, mode === 'grades' ? 'Notas' : 'Frequência');
      } else {
        const columns = Object.keys(rows[0]);
        const tableRows = rows.map((row) => columns.map((column) => row[column]));
        const html = buildTableDocument(
          reportTitle,
          reportSubtitle,
          columns,
          tableRows,
        ).replace(
          '</head>',
          '<style>th{font-size:10px}td{font-size:9px}table{table-layout:auto}body{margin:18px}</style></head>',
        );
        await exportPdfFile(html, reportTitle);
      }
      setNotice(`${rows.length} lançamento(s) preparado(s) para exportação.`);
    } catch (exportError: unknown) {
      setExportError(exportError instanceof Error ? exportError.message : 'Não foi possível gerar a exportação.');
    } finally {
      setExporting(null);
    }
  }

  function renderGroup({ item }: { item: ReportGroup }) {
    const progress = mode === 'grades'
      ? item.average === null ? 0 : Math.max(0, Math.min(100, (item.average / 20) * 100))
      : item.attendanceRate ?? 0;
    return (
      <View style={styles.resultCard}>
        <View style={styles.resultHeader}>
          <View style={styles.resultCopy}>
            <Text style={styles.resultTitle}>{item.title}</Text>
            {item.detail ? <Text style={styles.resultDetail}>{item.detail}</Text> : null}
          </View>
          <Text style={styles.resultValue}>
            {mode === 'grades'
              ? item.average === null ? '—' : `${formatScore(item.average)}/20`
              : formatPercent(item.attendanceRate)}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${progress}%`, backgroundColor: mode === 'grades' ? colors.primary : colors.success },
            ]}
          />
        </View>
        {mode === 'grades' ? (
          <Text style={styles.resultMeta}>
            {item.recordCount} avaliação(ões) · {item.studentCount} aluno(s) com nota
          </Text>
        ) : (
          <Text style={styles.resultMeta}>
            {item.present} presença(s) · {item.late} atraso(s) · {item.absent} falta(s) · {item.justified} justificada(s)
          </Text>
        )}
      </View>
    );
  }

  const reportHeader = (
    <View style={styles.content}>
      <View style={styles.heading}>
        <View style={styles.titleCopy}>
          <Text style={styles.title}>Acompanhamento pedagógico</Text>
          <Text style={styles.subtitle}>
            Consulte notas e frequência por aluno, turma, disciplina ou nível. Os dados respeitam as permissões da sua conta.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={loadingOptions || loadingRows}
          onPress={() => setRefreshKey((key) => key + 1)}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>Atualizar</Text>
        </Pressable>
      </View>

      {error ? <InlineMessage>{error}</InlineMessage> : null}
      {notice ? <InlineMessage variant="info">{notice}</InlineMessage> : null}
      {loadingOptions ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Carregando filtros e dados escolares…</Text>
        </View>
      ) : null}
      {!loadingOptions && !error && options && !options.classes.length ? (
        <InlineMessage variant="info">
          Não há turmas disponíveis para este perfil.
        </InlineMessage>
      ) : null}
      {!loadingOptions && !profile?.school_id && profile ? (
        <InlineMessage variant="info">
          Esta conta não está associada a uma escola.
        </InlineMessage>
      ) : null}

      {options?.classes.length ? (
        <View style={styles.filters}>
          <Text style={styles.sectionTitle}>Filtros</Text>
          <ChoiceChips label="Dados" value={mode} options={reportOptions} onChange={setMode} />
          <ChoiceChips label="Ano letivo" value={effectiveAcademicYear} options={yearOptions} onChange={setAcademicYear} />
          {mode === 'grades' ? (
            <ChoiceChips label="Período" value={term} options={termOptions} onChange={setTerm} />
          ) : null}
          <ChoiceChips label="Nível" value={effectiveLevel} options={levelOptions} onChange={setLevel} />
          <ChoiceChips label="Turma" value={effectiveClassId} options={classOptions} onChange={setClassId} />
          <ChoiceChips label="Disciplina" value={effectiveSubjectId} options={subjectOptions} onChange={setSubjectId} />
          <TextField
            label="Aluno (nome ou número)"
            value={studentSearch}
            onChangeText={setStudentSearch}
            placeholder="Pesquisar aluno"
          />
        </View>
      ) : null}

      <View style={styles.summarySection}>
        <Text style={styles.sectionTitle}>Resumo · {reportTitle}</Text>
        {loadingRows ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.muted}>Atualizando lançamentos…</Text>
          </View>
        ) : null}
        {mode === 'grades' ? (
          <View style={styles.summaryGrid}>
            <SummaryCard label="Média ponderada" value={gradeAverage === null ? '—' : `${formatScore(gradeAverage)}/20`} note={selectedTermLabel} accent={colors.primary} colors={colors} />
            <SummaryCard label="Avaliações" value={String(filteredGrades.length)} note="Lançamentos ativos" accent={colors.primaryStrong} colors={colors} />
            <SummaryCard label="Alunos avaliados" value={String(new Set(filteredGrades.map((row) => row.student_id)).size)} note="Com pelo menos uma nota" accent={colors.success} colors={colors} />
          </View>
        ) : (
          <View style={styles.summaryGrid}>
            <SummaryCard label="Frequência efetiva" value={formatPercent(attendanceRate)} note="Presença + meio crédito por atraso" accent={colors.success} colors={colors} />
            <SummaryCard label="Presenças e atrasos" value={`${attendanceCounts.present} / ${attendanceCounts.late}`} note="Presenças / atrasos" accent={colors.primary} colors={colors} />
            <SummaryCard label="Faltas" value={String(attendanceCounts.absent)} note={`${attendanceCounts.justified} justificadas, fora da taxa`} accent={colors.warning} colors={colors} />
          </View>
        )}
        {mode === 'attendance' ? (
          <Text style={styles.explanation}>
            A taxa segue o cálculo escolar: presença vale 1, atraso vale 0,5 e falta justificada não entra no denominador.
          </Text>
        ) : null}
      </View>

      <View style={styles.resultsHeading}>
        <Text style={styles.sectionTitle}>Detalhamento</Text>
        <ChoiceChips
          label="Agrupar por"
          value={dimension}
          options={dimensionOptions}
          onChange={setDimension}
        />
      </View>

      <View style={styles.exportSection}>
        <Text style={styles.sectionTitle}>Exportar dados filtrados</Text>
        <Text style={styles.explanation}>
          Os ficheiros incluem nomes e números dos alunos, sem identificadores técnicos do banco.
        </Text>
        <PrimaryButton
          label={exporting === 'pdf' ? 'Preparando PDF…' : 'Guardar como PDF'}
          loading={exporting === 'pdf'}
          disabled={exporting !== null || loadingRows}
          onPress={() => { void exportReport('pdf'); }}
        />
        <PrimaryButton
          label={exporting === 'excel' ? 'Preparando Excel…' : 'Exportar para Excel'}
          loading={exporting === 'excel'}
          disabled={exporting !== null || loadingRows}
          onPress={() => { void exportReport('excel'); }}
        />
      </View>
    </View>
  );

  return (
    <Can role={['teacher', 'admin', 'secretary']} currentRole={profile?.role}>
      <FlatList
        data={groups}
        keyExtractor={(item) => item.key}
        renderItem={renderGroup}
        ListHeaderComponent={reportHeader}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {loadingRows ? 'Carregando lançamentos…' : 'Nenhum lançamento encontrado'}
            </Text>
            <Text style={styles.muted}>
              Ajuste os filtros ou confirme se já existem notas ou registos de frequência para esta seleção.
            </Text>
          </View>
        )}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
      />
    </Can>
  );
}

function SummaryCard({
  label,
  value,
  note,
  accent,
  colors,
}: {
  label: string;
  value: string;
  note: string;
  accent: string;
  colors: AppColors;
}) {
  const styles = createStyles(colors);
  return (
    <View style={[styles.summaryCard, { borderLeftColor: accent }]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryNote}>{note}</Text>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    listContent: { flexGrow: 1, paddingBottom: 32, backgroundColor: colors.background },
    content: { padding: 18, gap: 18 },
    heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    titleCopy: { flex: 1, gap: 6 },
    title: { color: colors.text, fontSize: 25, fontWeight: '800' },
    subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20 },
    refreshButton: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
    },
    refreshText: { color: colors.primaryStrong, fontSize: 13, fontWeight: '700' },
    filters: {
      gap: 15,
      padding: 16,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
    summarySection: { gap: 12 },
    summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    summaryCard: {
      flexGrow: 1,
      flexBasis: '30%',
      minWidth: 130,
      minHeight: 106,
      justifyContent: 'space-between',
      padding: 13,
      borderLeftWidth: 4,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderTopColor: colors.border,
      borderRightColor: colors.border,
      borderBottomColor: colors.border,
    },
    summaryLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    summaryValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
    summaryNote: { color: colors.muted, fontSize: 11, lineHeight: 15 },
    explanation: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    resultsHeading: { gap: 12 },
    exportSection: {
      gap: 10,
      padding: 15,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resultCard: {
      gap: 10,
      marginHorizontal: 18,
      marginBottom: 10,
      padding: 14,
      borderRadius: 13,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    resultCopy: { flex: 1, gap: 3 },
    resultTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    resultDetail: { color: colors.muted, fontSize: 12 },
    resultValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
    progressTrack: { height: 7, overflow: 'hidden', borderRadius: 5, backgroundColor: colors.surfaceMuted },
    progressFill: { height: '100%', borderRadius: 5 },
    resultMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
    muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    empty: { gap: 6, paddingHorizontal: 18, paddingVertical: 20 },
    emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  });
}

export default function AcademicReportsScreen() {
  return <AcademicReportsContent />;
}
