import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useEffect, useState } from 'react';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { formatDate, formatFCFA } from '@/lib/formatters';
import { getSupabase } from '@/lib/supabase';
import { expenseSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type Expense = Database['public']['Tables']['school_expenses']['Row'];
type ExpenseCategory = Expense['category'];
type PaymentMethod = Expense['payment_method'];

const categories: { value: ExpenseCategory; label: string }[] = [
  { value: 'salaries', label: 'Salários' },
  { value: 'utilities', label: 'Água/luz' },
  { value: 'supplies', label: 'Material' },
  { value: 'maintenance', label: 'Manutenção' },
  { value: 'transport', label: 'Transporte' },
  { value: 'food', label: 'Alimentação' },
  { value: 'other', label: 'Outro' },
];

const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'bank_transfer', label: 'Transferência' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'check', label: 'Cheque' },
  { value: 'other', label: 'Outro' },
];

const categoryLabels: Record<ExpenseCategory, string> = {
  salaries: 'Salários',
  utilities: 'Água/luz',
  supplies: 'Material',
  maintenance: 'Manutenção',
  transport: 'Transporte',
  food: 'Alimentação',
  other: 'Outro',
};

const methodLabels: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  bank_transfer: 'Transferência',
  mobile_money: 'Mobile money',
  check: 'Cheque',
  other: 'Outro',
};

export default function ExpensesScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const schoolId = profile?.school_id ?? null;
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [payee, setPayee] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentDate, setPaymentDate] = useState('');
  const [reference, setReference] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const isLoading = schoolId ? loading : false;

  useEffect(() => {
    if (!schoolId) return;
    let active = true;
    const currentSchoolId = schoolId;

    async function loadExpenses() {
      const client = getSupabase();
      const [dateResult, expenseResult] = await Promise.all([
        client.rpc('gestescola_current_date'),
        client.from('school_expenses')
          .select('id, expense_number, school_id, category, payee, description, amount, currency, payment_method, payment_date, reference, status, recorded_by, created_at')
          .eq('school_id', currentSchoolId)
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(100),
      ]);
      if (dateResult.error) throw dateResult.error;
      if (expenseResult.error) throw expenseResult.error;
      const currentDate = dateResult.data;
      if (!currentDate) throw new Error('Não foi possível obter a data atual da escola.');
      if (!active) return;

      setPaymentDate((value) => value || currentDate);
      setExpenses(expenseResult.data ?? []);
      setError(null);
    }

    void loadExpenses()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as despesas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [schoolId, refreshKey]);

  async function recordExpense() {
    setError(null);
    setNotice(null);
    if (!profile || !schoolId) {
      setError('Esta conta não está associada a uma escola e não pode lançar despesas.');
      return;
    }

    const parsed = expenseSchema.safeParse({
      category,
      payee: payee.trim() || undefined,
      description,
      amount,
      payment_method: paymentMethod,
      payment_date: paymentDate,
      reference: reference.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da despesa.');
      return;
    }

    setSaving(true);
    try {
      const { error: insertError } = await getSupabase().from('school_expenses').insert({
        school_id: schoolId,
        category: parsed.data.category,
        payee: parsed.data.payee || null,
        description: parsed.data.description,
        amount: parsed.data.amount,
        currency: 'XOF',
        payment_method: parsed.data.payment_method,
        payment_date: parsed.data.payment_date,
        reference: parsed.data.reference || null,
        recorded_by: profile.id,
      });
      if (insertError) throw insertError;

      setPayee('');
      setDescription('');
      setAmount('');
      setReference('');
      setNotice('Despesa registada e incluída no movimento financeiro.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao registar a despesa.');
    } finally {
      setSaving(false);
    }
  }

  function confirmVoid(expense: Expense) {
    Alert.alert(
      'Anular despesa',
      `A despesa ${expense.expense_number} ficará anulada, mas continuará no histórico.`,
      [
        { text: 'Manter', style: 'cancel' },
        { text: 'Anular', style: 'destructive', onPress: () => { void voidExpense(expense); } },
      ],
    );
  }

  async function voidExpense(expense: Expense) {
    setError(null);
    const { error: updateError } = await getSupabase()
      .from('school_expenses')
      .update({ status: 'voided' })
      .eq('id', expense.id)
      .eq('status', 'confirmed');
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(`Despesa ${expense.expense_number} anulada; o histórico foi preservado.`);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  return (
    <Can role={['admin', 'finance']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Saídas</Text>
          <Text style={styles.subtitle}>Registe despesas pagas pela escola em FCFA (XOF). Os registos anulados ficam no histórico.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova despesa</Text>
          <ChoiceChips label="Categoria" value={category} options={categories} onChange={setCategory} />
          <TextField label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: material escolar de outubro" />
          <TextField label="Beneficiário/fornecedor (opcional)" value={payee} onChangeText={setPayee} placeholder="Nome" />
          <TextField label="Valor em FCFA" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="Ex.: 25000" />
          <TextField label="Data (AAAA-MM-DD)" value={paymentDate} onChangeText={setPaymentDate} placeholder="AAAA-MM-DD" />
          <ChoiceChips label="Método" value={paymentMethod} options={paymentMethods} onChange={setPaymentMethod} />
          <TextField label="Referência (opcional)" value={reference} onChangeText={setReference} placeholder="N.º de operação ou observação" />
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Registar despesa" loading={saving} onPress={() => { void recordExpense(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Despesas recentes</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.actionText}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {isLoading && <Text style={styles.muted}>Carregando despesas…</Text>}
        {!isLoading && expenses.length === 0 && !error && (
          <Text style={styles.empty}>Ainda não há despesas registadas nesta escola.</Text>
        )}
        {expenses.map((expense) => (
          <View key={expense.id} style={styles.expenseCard}>
            <View style={styles.expenseHeading}>
              <View style={styles.expenseCopy}>
                <Text style={styles.description}>{expense.description}</Text>
                <Text style={styles.muted}>
                  {expense.expense_number} · {formatDate(expense.payment_date)} · {categoryLabels[expense.category]}
                </Text>
              </View>
              <Text style={styles.amount}>{formatFCFA(Number(expense.amount))}</Text>
            </View>
            <Text style={styles.detail}>
              {expense.payee ? `${expense.payee} · ` : ''}{methodLabels[expense.payment_method]}
              {expense.reference ? ` · ${expense.reference}` : ''}
            </Text>
            {expense.status === 'confirmed' ? (
              <TouchableOpacity accessibilityRole="button" onPress={() => confirmVoid(expense)}>
                <Text style={styles.dangerText}>Anular despesa</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.dangerText}>Anulada — mantida no histórico</Text>
            )}
          </View>
        ))}
        {expenses.length === 100 && (
          <Text style={styles.muted}>A lista mostra as 100 despesas recentes.</Text>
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
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actionText: { color: '#2563eb', fontWeight: '700' },
  expenseCard: { gap: 9, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  expenseHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  expenseCopy: { flex: 1, gap: 4 },
  description: { color: '#0f172a', fontSize: 16, fontWeight: '700' },
  amount: { color: '#0f172a', fontSize: 15, fontWeight: '800', textAlign: 'right' },
  detail: { color: '#334155', fontSize: 14 },
  dangerText: { color: '#b91c1c', fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
});
