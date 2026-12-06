import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton } from '@/components/ui/FormControls';
import { exportExcelFile, type ExportRow } from '@/lib/exports';
import { formatDate, formatScore } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type ExportKind = 'students' | 'enrollments' | 'grades' | 'attendance';
type PageResult<T> = { data: T[] | null; error: { message: string } | null };
const pageSize = 500;

const exportOptions: { kind: ExportKind; label: string; description: string }[] = [
  { kind: 'students', label: 'Exportar lista de alunos', description: 'Nomes, e-mails e estado das contas ativas e inativas.' },
  { kind: 'enrollments', label: 'Exportar matrículas', description: 'Vínculos de alunos às turmas e o respetivo estado.' },
  { kind: 'grades', label: 'Exportar notas', description: 'Avaliações, períodos, pesos e notas lançadas.' },
  { kind: 'attendance', label: 'Exportar frequência', description: 'Registos de presença, atraso, falta e justificativa.' },
];

async function fetchAllPages<T>(
  loadPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await loadPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

export default function AdminExportsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const schoolId = profile?.school_id ?? null;
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function rowsFor(kind: ExportKind): Promise<ExportRow[]> {
    if (!schoolId) throw new Error('Associe esta conta a uma escola antes de exportar dados.');
    const client = getSupabase();

    switch (kind) {
      case 'students': {
        const rows = await fetchAllPages<Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'full_name' | 'email' | 'active'>>(
          (from, to) => client.from('profiles')
            .select('id, full_name, email, active')
            .eq('school_id', schoolId)
            .eq('role', 'student')
            .order('full_name')
            .order('id')
            .range(from, to),
        );
        return rows.map((row) => ({
          'ID do aluno': row.id,
          Nome: row.full_name,
          'E-mail': row.email ?? '',
          Estado: row.active ? 'Ativo' : 'Inativo',
        }));
      }
      case 'enrollments': {
        const rows = await fetchAllPages<Database['public']['Tables']['enrollments']['Row']>(
          (from, to) => client.from('enrollments')
            .select('id, school_id, student_id, class_id, enrollment_date, status, created_at')
            .eq('school_id', schoolId)
            .order('enrollment_date', { ascending: false })
            .order('id')
            .range(from, to),
        );
        return rows.map((row) => ({
          'ID da matrícula': row.id,
          'ID do aluno': row.student_id,
          'ID da turma': row.class_id,
          'Data da matrícula': formatDate(row.enrollment_date),
          Estado: row.status,
        }));
      }
      case 'grades': {
        const rows = await fetchAllPages<Database['public']['Tables']['grades']['Row']>(
          (from, to) => client.from('grades')
            .select('id, school_id, student_id, subject_id, class_id, term, assessment_type, score, weight, created_by, active, created_at')
            .eq('school_id', schoolId)
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to),
        );
        return rows.map((row) => ({
          'ID da avaliação': row.id,
          'ID do aluno': row.student_id,
          'ID da disciplina': row.subject_id,
          'ID da turma': row.class_id,
          Período: row.term,
          Avaliação: row.assessment_type,
          Nota: formatScore(Number(row.score)),
          Peso: Number(row.weight),
          Estado: row.active ? 'Ativa' : 'Inativa',
          'Lançado em': dateTime(row.created_at),
        }));
      }
      case 'attendance': {
        const rows = await fetchAllPages<Database['public']['Tables']['attendance']['Row']>(
          (from, to) => client.from('attendance')
            .select('id, school_id, student_id, class_id, subject_id, date, status, notes, active, created_at')
            .eq('school_id', schoolId)
            .order('date', { ascending: false })
            .order('id')
            .range(from, to),
        );
        const statusLabels = {
          present: 'Presente',
          absent: 'Falta',
          late: 'Atraso',
          justified: 'Justificada',
        } satisfies Record<Database['public']['Enums']['gestescola_attendance_status'], string>;
        return rows.map((row) => ({
          'ID do registo': row.id,
          'ID do aluno': row.student_id,
          'ID da turma': row.class_id,
          'ID da disciplina': row.subject_id ?? '',
          Data: formatDate(row.date),
          Estado: statusLabels[row.status],
          Observações: row.notes ?? '',
        }));
      }
    }
  }

  async function exportData(kind: ExportKind) {
    setError(null);
    setNotice(null);
    setExporting(kind);
    try {
      const rows = await rowsFor(kind);
      if (rows.length === 0) {
        setNotice('Não há registos deste tipo para exportar.');
        return;
      }
      const option = exportOptions.find((item) => item.kind === kind);
      await exportExcelFile(rows, `gestescola-${kind}`, option?.label ?? 'Dados');
      setNotice(`${rows.length} registo(s) incluído(s) na folha de cálculo.`);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao exportar os dados.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <Can role={['admin']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Exportar dados</Text>
          <Text style={styles.subtitle}>Gere folhas Excel com os registos da sua escola. Os dados são paginados e respeitam as permissões da conta.</Text>
        </View>
        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="info">{notice}</InlineMessage>}
        {!schoolId && (
          <InlineMessage variant="info">Esta conta não está associada a uma escola; selecione uma escola antes de exportar.</InlineMessage>
        )}
        {exportOptions.map((option) => (
          <View key={option.kind} style={styles.card}>
            <Text style={styles.cardTitle}>{option.label}</Text>
            <Text style={styles.cardDescription}>{option.description}</Text>
            <PrimaryButton
              label={exporting === option.kind ? 'A preparar ficheiro…' : 'Exportar Excel'}
              loading={exporting === option.kind}
              disabled={!schoolId || exporting !== null}
              onPress={() => { void exportData(option.kind); }}
            />
          </View>
        ))}
        <Text style={styles.note}>Os identificadores incluídos permitem relacionar os registos sem expor dados de outras escolas.</Text>
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 16 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  card: { padding: 16, gap: 10, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  cardDescription: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  note: { color: '#64748b', fontSize: 13, lineHeight: 18 },
});
