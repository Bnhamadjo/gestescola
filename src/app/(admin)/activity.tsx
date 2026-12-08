import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage } from '@/components/ui/FormControls';
import { formatFCFA } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database, Json } from '@/types/database';

type AuditEntry = Database['public']['Tables']['audit_log']['Row'];
type StaffProfile = Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'full_name' | 'role'>;
type StaffRoleFilter = 'all' | 'secretary' | 'finance' | 'admin';

const roleOptions: { value: StaffRoleFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'secretary', label: 'Secretaria' },
  { value: 'finance', label: 'Finanças' },
  { value: 'admin', label: 'Administração' },
];

const entityLabels: Record<string, string> = {
  school_payments: 'recebimento',
  school_expenses: 'despesa',
  students: 'ficha de aluno',
  enrollments: 'matrícula',
  guardians: 'vínculo familiar',
  student_history: 'acompanhamento de aluno',
};

const actionLabels: Record<string, string> = {
  INSERT: 'registou',
  UPDATE: 'atualizou',
  DELETE: 'removeu',
};

const categoryLabels: Record<string, string> = {
  salaries: 'Salários',
  utilities: 'Água/luz',
  supplies: 'Material',
  maintenance: 'Manutenção',
  transport: 'Transporte',
  food: 'Alimentação',
  other: 'Outro',
};

const roleLabels: Record<StaffProfile['role'], string> = {
  super_admin: 'Superadmin',
  admin: 'Administração',
  secretary: 'Secretaria',
  finance: 'Finanças',
  teacher: 'Professor',
  student: 'Aluno',
  parent: 'Responsável',
};

export default function ActivityScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const schoolId = profile?.school_id ?? null;
  const [roleFilter, setRoleFilter] = useState<StaffRoleFilter>('all');
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const isLoading = schoolId ? loading : false;

  useEffect(() => {
    if (!schoolId || profile?.role !== 'admin') return;
    let active = true;
    const currentSchoolId = schoolId;
    const filterRoles: ('secretary' | 'finance' | 'admin')[] = roleFilter === 'all'
        ? ['secretary', 'finance', 'admin']
      : [roleFilter];

    async function loadActivity() {
      const { data: staffData, error: staffError } = await getSupabase()
        .from('profiles')
        .select('id, full_name, role')
        .eq('school_id', currentSchoolId)
        .in('role', filterRoles)
        .order('full_name');
      if (staffError) throw staffError;
      const selectedStaff = staffData ?? [];
      if (!active) return;
      setStaff(selectedStaff);

      if (selectedStaff.length === 0) {
        setEntries([]);
        setError(null);
        return;
      }

      const { data: auditData, error: auditError } = await getSupabase()
        .from('audit_log')
        .select('id, school_id, actor_id, table_name, record_id, action, payload, created_at')
        .eq('school_id', currentSchoolId)
        .in('actor_id', selectedStaff.map((member) => member.id))
        .order('created_at', { ascending: false })
        .limit(200);
      if (auditError) throw auditError;
      if (!active) return;
      setEntries(auditData ?? []);
      setError(null);
    }

    void loadActivity()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar a atividade da equipa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile?.role, roleFilter, schoolId, refreshKey]);

  const staffById = useMemo(
    () => new Map(staff.map((member) => [member.id, member])),
    [staff],
  );

  return (
    <Can role={['admin']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Atividade da equipa</Text>
          <Text style={styles.subtitle}>Acompanhe as operações da secretaria, finanças e do seu próprio perfil administrativo.</Text>
        </View>

        <ChoiceChips
          label="Perfil"
          value={roleFilter}
          options={roleOptions}
          onChange={(value) => {
            setLoading(true);
            setRoleFilter(value);
          }}
        />
        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Registos recentes</Text>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={isLoading}
            onPress={() => {
              setLoading(true);
              setRefreshKey((key) => key + 1);
            }}
          >
            <Text style={[styles.refresh, isLoading && styles.disabled]}>{isLoading ? 'A atualizar…' : 'Atualizar'}</Text>
          </TouchableOpacity>
        </View>
        {error && <InlineMessage>{error}</InlineMessage>}
        {isLoading && <Text style={styles.muted}>Carregando atividade…</Text>}
        {!isLoading && staff.length === 0 && !error && (
          <Text style={styles.empty}>Não há perfis nesta escola para o filtro selecionado.</Text>
        )}
        {!isLoading && staff.length > 0 && entries.length === 0 && !error && (
          <Text style={styles.empty}>Ainda não há operações registadas para este perfil.</Text>
        )}
        {!isLoading && entries.map((entry) => {
          const member = entry.actor_id ? staffById.get(entry.actor_id) : undefined;
          if (!member) return null;
          return (
            <View key={entry.id} style={styles.activityCard}>
              <View style={styles.activityHeading}>
                <View style={styles.activityCopy}>
                  <Text style={styles.actorName}>{member.full_name}</Text>
                  <Text style={styles.muted}>
                    {roleLabel(member.role)} · {formatTimestamp(entry.created_at)}
                  </Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{entityLabels[entry.table_name] ?? 'registo'}</Text>
                </View>
              </View>
              <Text style={styles.action}>
                {actionLabels[entry.action] ?? 'alterou'} {entityLabels[entry.table_name] ?? 'um registo'}
                {activitySummary(entry.table_name, entry.payload)}
              </Text>
            </View>
          );
        })}
        {entries.length === 200 && (
          <Text style={styles.muted}>A lista mostra as 200 operações mais recentes deste perfil.</Text>
        )}
        <Text style={styles.note}>
          Para atuar nos módulos, use a sua própria conta de administrador. As operações ficam registadas com a identidade de quem as executou; não há troca de identidade.
        </Text>
      </ScrollView>
    </Can>
  );
}

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString('pt-PT');
}

function roleLabel(role: StaffProfile['role']) {
  return roleLabels[role];
}

function activitySummary(tableName: string, payload: Json) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return '';
  const data = payload as { [key: string]: Json | undefined };
  const record = (value: Json | undefined) => (
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as { [key: string]: Json | undefined }
      : null
  );
  const details = record(data.new) ?? record(data.old) ?? data;
  const category = typeof details.category === 'string'
    ? tableName === 'student_history'
      ? historyCategoryLabels[details.category] ?? details.category
      : categoryLabels[details.category] ?? details.category
    : null;
  const purpose = tableName === 'school_payments' && typeof details.purpose === 'string'
    ? details.purpose
    : null;
  const amount = typeof details.amount === 'number' || typeof details.amount === 'string'
    ? formatFCFA(Number(details.amount))
    : null;
  const eventType = tableName === 'student_history' && typeof details.event_type === 'string'
    ? historyEventLabels[details.event_type] ?? details.event_type
    : null;
  const enrollmentStatus = tableName === 'enrollments' && typeof details.status === 'string'
    ? enrollmentStatusLabels[details.status] ?? details.status
    : null;
  return category || purpose || amount || eventType || enrollmentStatus
    ? ` · ${[eventType, category, enrollmentStatus, purpose, amount].filter(Boolean).join(' — ')}`
    : '';
}

const historyEventLabels: Record<string, string> = {
  daily_record: 'registo diário',
  enrollment: 'matrícula',
  note: 'nota',
  transfer: 'transferência',
  promotion: 'transição de turma',
  status_change: 'mudança de estado',
};

const historyCategoryLabels: Record<string, string> = {
  attendance: 'assiduidade',
  behavior: 'comportamento',
  punctuality: 'pontualidade',
  positive: 'observação positiva',
  academic: 'pedagógico',
  health: 'saúde',
  other: 'outro',
};

const enrollmentStatusLabels: Record<string, string> = {
  active: 'ativa',
  inactive: 'inativa',
  transferred: 'transferida',
};

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  refresh: { color: '#2563eb', fontWeight: '700' },
  disabled: { opacity: 0.55 },
  activityCard: { gap: 9, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  activityHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  activityCopy: { flex: 1, gap: 4 },
  actorName: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#dbeafe' },
  badgeText: { color: '#1d4ed8', fontSize: 12, fontWeight: '700' },
  action: { color: '#334155', fontSize: 14, lineHeight: 20 },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
  note: { color: '#64748b', fontSize: 13, lineHeight: 19 },
});
