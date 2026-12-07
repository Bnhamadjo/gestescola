import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { InlineMessage } from '@/components/ui/FormControls';
import { buildTableDocument, exportPdfFile } from '@/lib/exports';
import { formatDate, formatFCFA } from '@/lib/formatters';
import { getPaymentErrorMessage } from '@/lib/paymentErrors';
import { getSupabase } from '@/lib/supabase';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type Payment = Database['public']['Tables']['school_payments']['Row'];
type PaymentHistoryProps = {
  studentIds: string[];
  studentNames: Record<string, string>;
};

const methodLabels: Record<Payment['payment_method'], string> = {
  cash: 'Dinheiro',
  bank_transfer: 'Transferência',
  mobile_money: 'Mobile money',
  check: 'Cheque',
  other: 'Outro',
};

const pageSize = 100;

export function PaymentHistory({ studentIds, studentNames }: PaymentHistoryProps) {
  const styles = useThemedStyles(baseStyles);
  const studentIdsKey = studentIds.join(':');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const hasStudentIds = studentIdsKey.length > 0;
  const loading = hasStudentIds && loadedFor !== studentIdsKey;
  const visiblePayments = loadedFor === studentIdsKey ? payments : [];

  useEffect(() => {
    let active = true;
    const ids = studentIdsKey ? studentIdsKey.split(':') : [];
    if (ids.length === 0) return () => { active = false; };

    async function loadPayments() {
      try {
        const { data, error: queryError } = await getSupabase()
          .from('school_payments')
          .select('id, receipt_number, school_id, student_id, amount, currency, payment_method, purpose, payment_date, reference, status, recorded_by, created_at')
          .in('student_id', ids)
          .order('payment_date', { ascending: false })
          .order('id', { ascending: false })
          .limit(pageSize);
        if (queryError) throw new Error(getPaymentErrorMessage(queryError));
        if (active) {
          setPayments(data ?? []);
          setError(null);
        }
      } catch (loadError: unknown) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar os recibos.');
      } finally {
        if (active) setLoadedFor(studentIdsKey);
      }
    }

    void loadPayments();

    return () => { active = false; };
  }, [studentIdsKey]);

  async function createReceipt(payment: Payment) {
    setError(null);
    setExportingId(payment.id);
    try {
      const studentName = studentNames[payment.student_id] ?? 'Aluno';
      const html = buildTableDocument(
        'Recibo de pagamento',
        `gestEscola · ${payment.receipt_number}`,
        ['Campo', 'Detalhe'],
        [
          ['Aluno', studentName],
          ['Valor recebido', formatFCFA(Number(payment.amount))],
          ['Finalidade', payment.purpose],
          ['Método de pagamento', methodLabels[payment.payment_method]],
          ['Data', formatDate(payment.payment_date)],
          ['Referência', payment.reference ?? '—'],
          ['Estado', 'Confirmado'],
        ],
      );
      await exportPdfFile(html, payment.receipt_number);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao gerar o recibo.');
    } finally {
      setExportingId(null);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {error && <InlineMessage>{error}</InlineMessage>}
      {loading && <Text style={styles.muted}>Carregando pagamentos…</Text>}
      {!loading && visiblePayments.length === 0 && !error && (
        <Text style={styles.empty}>Ainda não há pagamentos registados.</Text>
      )}
      {visiblePayments.map((payment) => (
        <View key={payment.id} style={styles.card}>
          <View style={styles.heading}>
            <View style={styles.copy}>
              <Text style={styles.student}>{studentNames[payment.student_id] ?? 'Aluno'}</Text>
              <Text style={styles.muted}>{payment.receipt_number} · {formatDate(payment.payment_date)}</Text>
            </View>
            <Text style={styles.amount}>{formatFCFA(Number(payment.amount))}</Text>
          </View>
          <Text style={styles.purpose}>{payment.purpose} · {methodLabels[payment.payment_method]}</Text>
          {payment.status === 'confirmed' ? (
            <TouchableOpacity
              accessibilityRole="button"
              disabled={exportingId !== null}
              onPress={() => { void createReceipt(payment); }}
              style={styles.action}
            >
              <Text style={styles.actionText}>
                {exportingId === payment.id ? 'A preparar recibo…' : 'Guardar recibo PDF'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.voided}>Anulado — recibo indisponível</Text>
          )}
        </View>
      ))}
      {visiblePayments.length === pageSize && (
        <Text style={styles.muted}>A lista mostra os 100 pagamentos mais recentes.</Text>
      )}
    </ScrollView>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 12 },
  card: { gap: 9, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  heading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  copy: { flex: 1, gap: 4 },
  student: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  amount: { color: '#0f172a', fontSize: 15, fontWeight: '800', textAlign: 'right' },
  purpose: { color: '#334155', fontSize: 14 },
  action: { alignSelf: 'flex-start', paddingVertical: 5 },
  actionText: { color: '#2563eb', fontWeight: '700' },
  voided: { color: '#b91c1c', fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
});
