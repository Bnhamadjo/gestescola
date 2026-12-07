import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { buildTableDocument, exportExcelFile, exportPdfFile, type ExportRow } from '@/lib/exports';
import { formatDate, formatFCFA } from '@/lib/formatters';
import { getPaymentErrorMessage } from '@/lib/paymentErrors';
import { getSupabase } from '@/lib/supabase';
import { paymentSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type Payment = Database['public']['Tables']['school_payments']['Row'];
type Student = Pick<Database['public']['Tables']['students']['Row'], 'id' | 'full_name'>;
type PaymentMethod = Payment['payment_method'];

const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'bank_transfer', label: 'Transferência' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'check', label: 'Cheque' },
  { value: 'other', label: 'Outro' },
];

const methodLabels: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  bank_transfer: 'Transferência',
  mobile_money: 'Mobile money',
  check: 'Cheque',
  other: 'Outro',
};

const pageSize = 100;

export default function PaymentsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const schoolId = profile?.school_id ?? null;
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [schoolName, setSchoolName] = useState('Escola');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [reference, setReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const isLoading = schoolId ? loading : false;

  const studentsById = useMemo(
    () => new Map(students.map((student) => [student.id, student.full_name])),
    [students],
  );
  const filteredStudents = useMemo(() => {
    const search = studentSearch.trim().toLocaleLowerCase();
    return students
      .filter((student) => !search || student.full_name.toLocaleLowerCase().includes(search))
      .slice(0, 5);
  }, [studentSearch, students]);

  useEffect(() => {
    if (!schoolId) {
      return;
    }

    const currentSchoolId = schoolId;
    let active = true;
    const client = getSupabase();
    async function load() {
      const [studentResult, paymentResult, schoolResult, dateResult] = await Promise.all([
        profile?.role === 'finance'
          ? client.rpc('gestescola_finance_students')
          : client.from('students')
            .select('id, full_name')
            .eq('school_id', currentSchoolId)
            .eq('active', true)
            .order('full_name'),
        client.from('school_payments')
          .select('id, receipt_number, school_id, student_id, amount, currency, payment_method, purpose, payment_date, reference, status, recorded_by, created_at')
          .eq('school_id', currentSchoolId)
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(pageSize),
        client.from('schools').select('name').eq('id', currentSchoolId).single(),
        client.rpc('gestescola_current_date'),
      ]);
      if (studentResult.error) throw studentResult.error;
      if (paymentResult.error) throw new Error(getPaymentErrorMessage(paymentResult.error));
      if (schoolResult.error) throw schoolResult.error;
      if (dateResult.error) throw dateResult.error;
      if (!dateResult.data) throw new Error('Não foi possível obter a data atual da escola.');
      if (!active) return;

      setStudents(studentResult.data ?? []);
      setPayments(paymentResult.data ?? []);
      setSchoolName(schoolResult.data.name);
      setPaymentDate(dateResult.data);
      setError(null);
    }

    void load()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar os pagamentos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile?.role, schoolId, refreshKey]);

  async function recordPayment() {
    setError(null);
    setNotice(null);
    if (!profile || !schoolId) {
      setError('Esta conta não está associada a uma escola e não pode lançar pagamentos.');
      return;
    }

    const parsed = paymentSchema.safeParse({
      student_id: studentId,
      amount,
      payment_method: paymentMethod,
      purpose,
      payment_date: paymentDate,
      reference: reference.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados do pagamento.');
      return;
    }

    setSaving(true);
    try {
      const { error: insertError } = await getSupabase().from('school_payments').insert({
        school_id: schoolId,
        student_id: parsed.data.student_id,
        amount: parsed.data.amount,
        currency: 'XOF',
        payment_method: parsed.data.payment_method,
        purpose: parsed.data.purpose,
        payment_date: parsed.data.payment_date,
        reference: parsed.data.reference?.trim() || null,
        recorded_by: profile.id,
      });
      if (insertError) throw new Error(getPaymentErrorMessage(insertError));

      setStudentId('');
      setStudentSearch('');
      setAmount('');
      setPurpose('');
      setReference('');
      setNotice('Pagamento registado. O recibo já pode ser gerado na lista.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao registar o pagamento.');
    } finally {
      setSaving(false);
    }
  }

  async function loadAllPayments(): Promise<Payment[]> {
    if (!schoolId) throw new Error('Esta conta não está associada a uma escola.');
    const allPayments: Payment[] = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error: queryError } = await getSupabase()
        .from('school_payments')
        .select('id, receipt_number, school_id, student_id, amount, currency, payment_method, purpose, payment_date, reference, status, recorded_by, created_at')
        .eq('school_id', schoolId)
        .order('payment_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + pageSize - 1);
      if (queryError) throw new Error(getPaymentErrorMessage(queryError));
      allPayments.push(...(data ?? []));
      if (!data || data.length < pageSize) return allPayments;
    }
  }

  async function exportPayments() {
    setError(null);
    setExporting(true);
    try {
      const allPayments = await loadAllPayments();
      const rows: ExportRow[] = allPayments.map((item) => ({
        Recibo: item.receipt_number,
        Aluno: studentsById.get(item.student_id) ?? 'Aluno indisponível',
        Data: formatDate(item.payment_date),
        Valor: formatFCFA(Number(item.amount)),
        Moeda: 'XOF',
        Método: methodLabels[item.payment_method],
        Finalidade: item.purpose,
        Estado: item.status === 'confirmed' ? 'Confirmado' : 'Anulado',
        Referência: item.reference ?? '',
      }));
      await exportExcelFile(rows, 'pagamentos-gestescola', 'Pagamentos');
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao exportar os pagamentos.');
    } finally {
      setExporting(false);
    }
  }

  async function createReceipt(payment: Payment) {
    setError(null);
    try {
      const html = buildTableDocument(
        'Recibo de pagamento',
        `${schoolName} · ${payment.receipt_number}`,
        ['Campo', 'Detalhe'],
        [
          ['Aluno', studentsById.get(payment.student_id) ?? 'Aluno indisponível'],
          ['Valor recebido', formatFCFA(Number(payment.amount))],
          ['Finalidade', payment.purpose],
          ['Método de pagamento', methodLabels[payment.payment_method]],
          ['Data', formatDate(payment.payment_date)],
          ['Referência', payment.reference ?? '—'],
          ['Estado', payment.status === 'confirmed' ? 'Confirmado' : 'Anulado'],
        ],
      );
      await exportPdfFile(html, payment.receipt_number);
    } catch (exportError: unknown) {
      setError(exportError instanceof Error ? exportError.message : 'Falha ao gerar o recibo.');
    }
  }

  function confirmVoid(payment: Payment) {
    Alert.alert(
      'Anular pagamento',
      `O recibo ${payment.receipt_number} ficará marcado como anulado. O registo será mantido para auditoria.`,
      [
        { text: 'Manter', style: 'cancel' },
        { text: 'Anular', style: 'destructive', onPress: () => { void voidPayment(payment); } },
      ],
    );
  }

  async function voidPayment(payment: Payment) {
    setError(null);
    const { error: updateError } = await getSupabase()
      .from('school_payments')
      .update({ status: 'voided' })
      .eq('id', payment.id)
      .eq('status', 'confirmed');
    if (updateError) {
      setError(getPaymentErrorMessage(updateError));
      return;
    }
    setNotice(`Pagamento ${payment.receipt_number} anulado; o histórico foi preservado.`);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  return (
    <Can role={['admin', 'finance']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Pagamentos</Text>
          <Text style={styles.subtitle}>Registe recebimentos manuais e emita recibos em FCFA (XOF).</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Novo pagamento</Text>
          <TextField
            label="Buscar aluno"
            value={studentSearch}
            onChangeText={(value) => { setStudentSearch(value); setStudentId(''); }}
            placeholder="Digite o nome do aluno"
          />
          {filteredStudents.map((student) => (
            <TouchableOpacity
              key={student.id}
              accessibilityRole="button"
              accessibilityState={{ selected: studentId === student.id }}
              onPress={() => { setStudentId(student.id); setStudentSearch(student.full_name); }}
              style={[styles.option, studentId === student.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, studentId === student.id && styles.optionTextSelected]}>
                {student.full_name}
              </Text>
            </TouchableOpacity>
          ))}
          {students.length === 0 && !isLoading && (
            <Text style={styles.muted}>Cadastre alunos ativos antes de lançar recebimentos.</Text>
          )}
          <TextField label="Valor em FCFA" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="Ex.: 25000" />
          <TextField label="Finalidade" value={purpose} onChangeText={setPurpose} placeholder="Ex.: Propina de outubro" />
          <TextField label="Data (AAAA-MM-DD)" value={paymentDate} onChangeText={setPaymentDate} placeholder="AAAA-MM-DD" />
          <ChoiceChips label="Método" value={paymentMethod} options={paymentMethods} onChange={setPaymentMethod} />
          <TextField label="Referência (opcional)" value={reference} onChangeText={setReference} placeholder="N.º de operação ou observação" />
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Registar pagamento" loading={saving} disabled={!studentId} onPress={() => { void recordPayment(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Últimos pagamentos</Text>
          <TouchableOpacity accessibilityRole="button" disabled={exporting || payments.length === 0} onPress={() => { void exportPayments(); }}>
            <Text style={[styles.actionText, (exporting || payments.length === 0) && styles.disabledText]}>
              {exporting ? 'A exportar…' : 'Exportar Excel'}
            </Text>
          </TouchableOpacity>
        </View>
        {isLoading && <Text style={styles.muted}>Carregando pagamentos…</Text>}
        {!isLoading && payments.length === 0 && !error && (
          <Text style={styles.empty}>Ainda não há pagamentos registados nesta escola.</Text>
        )}
        {payments.map((payment) => (
          <View key={payment.id} style={styles.paymentCard}>
            <View style={styles.paymentHeading}>
              <View style={styles.paymentCopy}>
                <Text style={styles.studentName}>{studentsById.get(payment.student_id) ?? 'Aluno indisponível'}</Text>
                <Text style={styles.muted}>{payment.receipt_number} · {formatDate(payment.payment_date)}</Text>
              </View>
              <Text style={styles.amount}>{formatFCFA(Number(payment.amount))}</Text>
            </View>
            <Text style={styles.purpose}>{payment.purpose} · {methodLabels[payment.payment_method]}</Text>
            <View style={styles.actions}>
              {payment.status === 'confirmed' ? (
                <>
                  <TouchableOpacity accessibilityRole="button" onPress={() => { void createReceipt(payment); }}>
                    <Text style={styles.actionText}>Gerar recibo PDF</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" onPress={() => confirmVoid(payment)}>
                    <Text style={styles.dangerText}>Anular</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <Text style={styles.dangerText}>Anulado — mantido no histórico</Text>
              )}
            </View>
          </View>
        ))}
        {payments.length === pageSize && (
          <Text style={styles.muted}>A lista mostra os 100 registos recentes; a exportação inclui todos os pagamentos.</Text>
        )}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 13, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  option: { padding: 11, borderRadius: 9, backgroundColor: '#f1f5f9' },
  optionSelected: { backgroundColor: '#2563eb' },
  optionText: { color: '#334155', fontSize: 14 },
  optionTextSelected: { color: '#fff', fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actionText: { color: '#2563eb', fontWeight: '700' },
  disabledText: { opacity: 0.55 },
  dangerText: { color: '#b91c1c', fontWeight: '700' },
  paymentCard: { gap: 9, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  paymentHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  paymentCopy: { flex: 1, gap: 4 },
  studentName: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  amount: { color: '#0f172a', fontSize: 15, fontWeight: '800', textAlign: 'right' },
  purpose: { color: '#334155', fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 4 },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
});
