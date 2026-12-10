import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { useStudentRecordId } from '@/hooks/useStudentRecordId';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Attendance = Database['public']['Tables']['attendance']['Row'];
type SchoolClass = Database['public']['Tables']['classes']['Row'];
type AttendanceItem = Attendance & { className: string };

export default function StudentAttendanceScreen() {
  const styles = useThemedStyles(baseStyles);
  const statusStyles = useThemedStyles(baseStatusStyles);
  const profile = useAuthStore((state) => state.profile);
  const { studentId, loading: studentLoading, error: studentError } = useStudentRecordId(profile?.id ?? null);
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!studentId) return;
    const currentStudentId = studentId;
    let active = true;

    async function loadAttendance() {
      const { data, error: attendanceError } = await getSupabase()
        .from('attendance')
        .select('id, school_id, student_id, class_id, subject_id, date, status, notes, active, created_at')
        .eq('student_id', currentStudentId)
        .eq('active', true)
        .order('date', { ascending: false })
        .limit(90);
      if (attendanceError) throw attendanceError;
      if (!data?.length) {
        if (active) setRecords([]);
        return;
      }

      const classIds = [...new Set(data.map((item) => item.class_id))];
      const { data: classData, error: classError } = await getSupabase()
        .from('classes')
        .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
        .in('id', classIds);
      if (classError) throw classError;
      const classes = new Map<string, SchoolClass>((classData ?? []).map((item) => [item.id, item]));
      if (active) {
        setRecords(data.map((item) => ({
          ...item,
          className: classes.get(item.class_id)?.name ?? 'Turma',
        })));
      }
    }

    void loadAttendance()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar frequência.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [studentId, refreshKey]);

  return (
    <Can role={['student']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Minha frequência</Text>
            <Text style={styles.subtitle}>Registros mais recentes da sua vida escolar.</Text>
          </View>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>

        {(error || studentError) && <InlineMessage>{error ?? studentError}</InlineMessage>}
        {(loading || studentLoading) && <Text style={styles.muted}>Carregando frequência…</Text>}
        {!loading && !studentLoading && !error && !studentError && records.length === 0 && (
          <Text style={styles.empty}>Ainda não há registros de frequência.</Text>
        )}
        {records.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.copy}>
              <Text style={styles.className}>{item.className}</Text>
              <Text style={styles.muted}>{formatDate(item.date)}</Text>
              {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
            </View>
            <Text style={[styles.status, statusStyles[item.status]]}>{statusLabel(item.status)}</Text>
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
}

function statusLabel(status: Attendance['status']) {
  const labels: Record<Attendance['status'], string> = {
    present: 'Presente',
    absent: 'Falta',
    late: 'Atraso',
    justified: 'Justificada',
  };
  return labels[status];
}

const baseStatusStyles = StyleSheet.create({
  present: { color: '#15803d', backgroundColor: '#dcfce7' },
  absent: { color: '#b91c1c', backgroundColor: '#fee2e2' },
  late: { color: '#b45309', backgroundColor: '#fef3c7' },
  justified: { color: '#475569', backgroundColor: '#e2e8f0' },
});

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  refresh: { color: '#2563eb', fontWeight: '700' },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  copy: { flex: 1, gap: 4 },
  className: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14 },
  notes: { color: '#475569', fontSize: 13 },
  status: { overflow: 'hidden', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, fontWeight: '700' },
  empty: { color: '#64748b', paddingVertical: 12 },
});
