import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { useStudentRecordId } from '@/hooks/useStudentRecordId';
import { buildTableDocument, exportExcelFile, exportPdfFile, type ExportRow } from '@/lib/exports';
import { formatScore } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Average = Database['public']['Views']['gestescola_student_term_averages']['Row'];
type Subject = Database['public']['Tables']['subjects']['Row'];
type AverageItem = Average & { subjectName: string };

export default function StudentGradesScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const { studentId, loading: studentLoading, error: studentError } = useStudentRecordId(profile?.id ?? null);
  const schoolId = profile?.school_id;
  const [averages, setAverages] = useState<AverageItem[]>([]);
  const [minimumGrade, setMinimumGrade] = useState(10);
  const [schoolName, setSchoolName] = useState('Escola');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!studentId) return;
    const currentStudentId = studentId;
    let active = true;

    async function loadGrades() {
      const averageRequest = getSupabase()
        .from('gestescola_student_term_averages')
        .select('school_id, student_id, subject_id, term, weighted_average')
        .eq('student_id', currentStudentId)
        .order('term');
      const minimumGradeRequest = schoolId
        ? getSupabase().from('schools').select('min_grade, name').eq('id', schoolId).maybeSingle()
        : Promise.resolve({ data: null, error: null });
      const [averageResult, minimumResult] = await Promise.all([averageRequest, minimumGradeRequest]);
      if (averageResult.error) throw averageResult.error;
      if (minimumResult.error) throw minimumResult.error;
      if (!averageResult.data?.length) {
        if (active) {
          setAverages([]);
          if (minimumResult.data) {
            setMinimumGrade(minimumResult.data.min_grade);
            setSchoolName(minimumResult.data.name);
          }
        }
        return;
      }

      const subjectIds = [...new Set(averageResult.data.map((item) => item.subject_id))];
      const { data: subjectData, error: subjectError } = await getSupabase()
        .from('subjects')
        .select('id, school_id, name, code, workload_hours, active, created_at')
        .in('id', subjectIds);
      if (subjectError) throw subjectError;
      const subjects = new Map<string, Subject>((subjectData ?? []).map((item) => [item.id, item]));

      if (active) {
        setMinimumGrade(minimumResult.data?.min_grade ?? 10);
        setSchoolName(minimumResult.data?.name ?? 'Escola');
        setAverages(averageResult.data.map((item) => ({
          ...item,
          subjectName: subjects.get(item.subject_id)?.name ?? 'Disciplina',
        })));
      }
    }

    void loadGrades()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as notas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [studentId, schoolId, refreshKey]);

  function resultLabel(value: number) {
    if (value >= minimumGrade) return 'Aprovado';
    if (value >= 8) return 'Recuperação';
    return 'Reprovado';
  }

  async function exportReport(format: 'pdf' | 'xlsx') {
    setError(null);
    setNotice(null);
    setExporting(format);
    try {
      const rows: ExportRow[] = averages.map((item) => {
        const value = Number(item.weighted_average);
        return {
          Disciplina: item.subjectName,
          Período: item.term,
          'Média ponderada': formatScore(value),
          Situação: resultLabel(value),
        };
      });
      if (rows.length === 0) throw new Error('Não há médias para incluir no boletim.');

      if (format === 'xlsx') {
        await exportExcelFile(rows, 'boletim-escolar', 'Boletim');
      } else {
        const tableRows = rows.map((row) => [
          row.Disciplina,
          row.Período,
          row['Média ponderada'],
          row.Situação,
        ]);
        const html = buildTableDocument(
          `${schoolName} — Boletim escolar`,
          `Aluno: ${profile?.full_name ?? 'Aluno'} · Nota mínima: ${formatScore(minimumGrade)}`,
          ['Disciplina', 'Período', 'Média ponderada', 'Situação'],
          tableRows,
        );
        await exportPdfFile(html, 'boletim-escolar');
      }
      setNotice(format === 'pdf' ? 'Boletim PDF preparado.' : 'Boletim Excel preparado.');
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao exportar o boletim.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <Can role={['student']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Minhas notas</Text>
            <Text style={styles.subtitle}>Médias ponderadas por disciplina e período.</Text>
          </View>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>

        {(error || studentError) && <InlineMessage>{error ?? studentError}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
        {(loading || studentLoading) && <Text style={styles.muted}>Carregando notas…</Text>}
        {!loading && !studentLoading && !error && !studentError && averages.length === 0 && (
          <Text style={styles.empty}>Ainda não há notas lançadas para sua conta.</Text>
        )}
        {averages.length > 0 && (
          <View style={styles.exportActions}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={exporting !== null}
              onPress={() => { void exportReport('pdf'); }}
              style={styles.exportButton}
            >
              <Text style={styles.exportText}>{exporting === 'pdf' ? 'A gerar PDF…' : 'Boletim PDF'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={exporting !== null}
              onPress={() => { void exportReport('xlsx'); }}
              style={styles.exportButton}
            >
              <Text style={styles.exportText}>{exporting === 'xlsx' ? 'A gerar Excel…' : 'Exportar Excel'}</Text>
            </TouchableOpacity>
          </View>
        )}
        {averages.map((item, index) => {
          const value = Number(item.weighted_average);
          const result = value >= minimumGrade
            ? { label: 'Aprovado', style: styles.approved }
            : value >= 8
              ? { label: 'Recuperação', style: styles.recovery }
              : { label: 'Reprovado', style: styles.failed };
          return (
            <View key={`${item.subject_id}-${item.term}-${index}`} style={styles.card}>
              <View style={styles.copy}>
                <Text style={styles.subject}>{item.subjectName}</Text>
                <Text style={styles.muted}>Período {item.term}</Text>
              </View>
              <View style={styles.scoreBlock}>
                <Text style={styles.score}>{value.toFixed(2)}</Text>
                <Text style={[styles.result, result.style]}>{result.label}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  refresh: { color: '#2563eb', fontWeight: '700' },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  copy: { flex: 1, gap: 4 },
  subject: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  scoreBlock: { alignItems: 'flex-end', gap: 4 },
  score: { color: '#0f172a', fontSize: 23, fontWeight: '800' },
  result: { fontSize: 12, fontWeight: '700' },
  approved: { color: '#15803d' },
  recovery: { color: '#b45309' },
  failed: { color: '#b91c1c' },
  muted: { color: '#64748b', fontSize: 14 },
  empty: { color: '#64748b', paddingVertical: 12 },
  exportActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  exportButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 10, backgroundColor: '#eff6ff' },
  exportText: { color: '#1d4ed8', fontWeight: '700' },
});
