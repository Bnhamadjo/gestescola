import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage } from '@/components/ui/FormControls';
import { formatFCFA } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type CashFlowSummary = Database['public']['Functions']['gestescola_cashflow_summary']['Returns'][number];

export default function CashFlowScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const schoolId = profile?.school_id ?? null;
  const [month, setMonth] = useState('');
  const [latestMonth, setLatestMonth] = useState('');
  const [summary, setSummary] = useState<CashFlowSummary | null>(null);
  const [summaryMonth, setSummaryMonth] = useState('');
  const [loadingDate, setLoadingDate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const loadingSummary = Boolean(month && summaryMonth !== month);

  useEffect(() => {
    if (!schoolId) return;
    let active = true;

    async function loadCurrentDate() {
      try {
        const { data, error: dateError } = await getSupabase().rpc('gestescola_current_date');
        if (dateError) throw dateError;
        if (!data) throw new Error('Não foi possível obter a data atual da escola.');
        if (active) {
          setMonth((current) => current || data.slice(0, 7));
          setLatestMonth(data.slice(0, 7));
          setError(null);
        }
      } catch (loadError: unknown) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar o período.');
      } finally {
        if (active) setLoadingDate(false);
      }
    }

    void loadCurrentDate();

    return () => { active = false; };
  }, [schoolId]);

  useEffect(() => {
    if (!schoolId || !month) return;
    let active = true;
    const startDate = `${month}-01`;
    const endDate = nextMonth(month);

    async function loadSummary() {
      try {
        const { data, error: summaryError } = await getSupabase().rpc('gestescola_cashflow_summary', {
          p_start_date: startDate,
          p_end_date: endDate,
        });
        if (summaryError) throw summaryError;
        if (!data?.[0]) throw new Error('O resumo financeiro não retornou dados para este período.');
        if (active) {
          setSummary(data[0]);
          setSummaryMonth(month);
          setError(null);
        }
      } catch (loadError: unknown) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar o fluxo financeiro.');
        if (active) {
          setSummary(null);
          setSummaryMonth(month);
        }
      }
    }

    void loadSummary();

    return () => { active = false; };
  }, [schoolId, month, refreshKey]);

  const monthLabel = month
    ? new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
      .format(new Date(`${month}-01T12:00:00`))
    : '';

  return (
    <Can role={['admin', 'finance']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Fluxo financeiro</Text>
          <Text style={styles.subtitle}>Resumo de entradas recebidas, despesas pagas e saldo líquido em FCFA (XOF).</Text>
        </View>

        <View style={styles.period}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={!month}
            onPress={() => setMonth((value) => shiftMonth(value, -1))}
            style={styles.periodButton}
          >
            <Text style={styles.periodButtonText}>Mês anterior</Text>
          </TouchableOpacity>
          <Text style={styles.periodLabel}>{loadingDate ? 'A obter período…' : monthLabel}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={!month || month >= latestMonth}
            onPress={() => setMonth((value) => shiftMonth(value, 1))}
            style={[styles.periodButton, (!month || month >= latestMonth) && styles.disabled]}
          >
            <Text style={styles.periodButtonText}>Seguinte</Text>
          </TouchableOpacity>
        </View>

        {error && <InlineMessage>{error}</InlineMessage>}
        {loadingSummary && <Text style={styles.muted}>Carregando movimento financeiro…</Text>}
        {!loadingSummary && summary && (
          <View style={styles.summaryGrid}>
            <SummaryCard label="Entradas confirmadas" value={summary.income} tone="income" styles={styles} />
            <SummaryCard label="Saídas confirmadas" value={summary.expenses} tone="expense" styles={styles} />
            <SummaryCard label="Saldo líquido" value={summary.balance} tone="balance" styles={styles} />
          </View>
        )}

        <TouchableOpacity
          accessibilityRole="button"
          disabled={loadingSummary}
          onPress={() => {
            setSummaryMonth('');
            setRefreshKey((key) => key + 1);
          }}
          style={styles.refresh}
        >
          <Text style={styles.refreshText}>Atualizar valores</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Registar movimento</Text>
        <View style={styles.navigation}>
          <Link href="/(admin)/payments" asChild>
            <Pressable accessibilityRole="link" style={styles.linkCard}>
              <Text style={styles.linkTitle}>Entradas</Text>
              <Text style={styles.linkDescription}>Consultar pagamentos recebidos e emitir recibos.</Text>
            </Pressable>
          </Link>
          <Link href="/(admin)/expenses" asChild>
            <Pressable accessibilityRole="link" style={styles.linkCard}>
              <Text style={styles.linkTitle}>Saídas</Text>
              <Text style={styles.linkDescription}>Registar e consultar despesas da escola.</Text>
            </Pressable>
          </Link>
        </View>
        <Text style={styles.note}>
          O saldo considera apenas movimentos confirmados no mês selecionado. Anulações permanecem no histórico e não entram no cálculo.
        </Text>
      </ScrollView>
    </Can>
  );
}

function nextMonth(value: string) {
  return shiftMonth(value, 1) + '-01';
}

function shiftMonth(value: string, delta: number) {
  if (!value) return value;
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  period: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  periodButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#dbeafe' },
  periodButtonText: { color: '#1d4ed8', fontSize: 13, fontWeight: '700' },
  periodLabel: { flex: 1, color: '#0f172a', fontSize: 16, fontWeight: '700', textAlign: 'center', textTransform: 'capitalize' },
  disabled: { opacity: 0.5 },
  summaryGrid: { gap: 10 },
  summaryCard: { minHeight: 105, justifyContent: 'space-between', gap: 12, padding: 16, borderRadius: 14, borderWidth: 1 },
  incomeCard: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  expenseCard: { backgroundColor: '#fff7ed', borderColor: '#fed7aa' },
  balanceCard: { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  summaryLabel: { color: '#334155', fontSize: 14, fontWeight: '600' },
  summaryValue: { color: '#0f172a', fontSize: 24, fontWeight: '800' },
  refresh: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  refreshText: { color: '#2563eb', fontWeight: '700' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  navigation: { gap: 10 },
  linkCard: { gap: 7, padding: 16, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  linkTitle: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  linkDescription: { color: '#64748b', lineHeight: 20 },
  note: { color: '#64748b', fontSize: 13, lineHeight: 19 },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
});

type CashFlowStyles = typeof baseStyles;

function SummaryCard({
  label,
  value,
  tone,
  styles,
}: {
  label: string;
  value: number;
  tone: 'income' | 'expense' | 'balance';
  styles: CashFlowStyles;
}) {
  return (
    <View style={[styles.summaryCard, tone === 'income' ? styles.incomeCard : tone === 'expense' ? styles.expenseCard : styles.balanceCard]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{formatFCFA(Number(value))}</Text>
    </View>
  );
}
