import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Can } from '@/components/ui/Can';
import { SignOutButton } from '@/components/ui/SignOutButton';
import { Link } from 'expo-router';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';

type DashboardStats = {
  schools: number;
  activeSchools: number;
  students: number;
  teachers: number;
  classes: number;
  enrollments: number;
};

const navigationItems = [
  { href: '/(admin)/users', label: 'Usuários', description: 'Crie e consulte os acessos da escola.', accent: '#7c3aed' },
  { href: '/(admin)/guardians', label: 'Vínculos familiares', description: 'Associe responsáveis aos alunos.', accent: '#db2777' },
  { href: '/(admin)/classes', label: 'Turmas', description: 'Cadastre e gerencie turmas.', accent: '#0891b2' },
  { href: '/(admin)/subjects', label: 'Disciplinas', description: 'Organize as disciplinas oferecidas.', accent: '#16a34a' },
  { href: '/(admin)/teaching-assignments', label: 'Atribuições pedagógicas', description: 'Associe professores a turmas e disciplinas.', accent: '#7c3aed' },
  { href: '/(admin)/enrollments', label: 'Matrículas', description: 'Matricule alunos e atualize vínculos.', accent: '#ea580c' },
  { href: '/(admin)/school-settings', label: 'Definições da escola', description: 'Carregue o logótipo, personalize cartões e campos de matrícula.', accent: '#9333ea' },
  { href: '/(admin)/announcements', label: 'Comunicados', description: 'Publique avisos para a comunidade escolar.', accent: '#2563eb' },
  { href: '/(admin)/payments', label: 'Pagamentos', description: 'Registe pagamentos manuais e emita recibos.', accent: '#0f766e' },
  { href: '/(admin)/expenses', label: 'Despesas', description: 'Registe e acompanhe as saídas da escola.', accent: '#c2410c' },
  { href: '/(admin)/cash-flow', label: 'Fluxo financeiro', description: 'Compare entradas, saídas e saldo por mês.', accent: '#047857' },
  { href: '/(admin)/activity', label: 'Atividade da equipa', description: 'Acompanhe operações da secretaria e finanças.', accent: '#4f46e5' },
  { href: '/(admin)/academic-reports', label: 'Relatórios pedagógicos', description: 'Acompanhe notas e frequência por aluno, turma, disciplina ou nível.', accent: '#0f766e' },
  { href: '/(admin)/exports', label: 'Exportações', description: 'Exporte alunos, matrículas, notas e frequência.', accent: '#4f46e5' },
] as const;

const schoolManagementItem = {
  href: '/(admin)/schools',
  label: 'Instituições e escolas',
  description: 'Crie escolas e acessos de administradores; gerencie estados e reativações.',
  accent: '#0f766e',
} as const;

const userManagementItem = {
  href: '/(admin)/users',
  label: 'Contas de usuários',
  description: 'Consulte e edite os perfis e acessos das escolas.',
  accent: '#7c3aed',
} as const;

const secretaryNavigationItems = navigationItems.filter(
  (item) => ['/(admin)/users', '/(admin)/guardians', '/(admin)/enrollments', '/(admin)/academic-reports'].includes(item.href),
);
const financeNavigationItems = navigationItems.filter(
  (item) => ['/(admin)/payments', '/(admin)/expenses', '/(admin)/cash-flow'].includes(item.href),
);

async function loadDashboardStats(
  schoolId: string | null,
  isSuperAdmin: boolean,
): Promise<DashboardStats> {
  const supabase = getSupabase();

  if (isSuperAdmin) {
    const [schools, activeSchools, students, teachers] = await Promise.all([
      supabase.from('schools').select('id', { count: 'exact', head: true }),
      supabase.from('schools')
        .select('id', { count: 'exact', head: true })
        .eq('active', true)
        .eq('lifecycle_status', 'active'),
      supabase.from('students').select('id', { count: 'exact', head: true }),
      supabase.from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'teacher')
        .eq('active', true),
    ]);

    const failedQuery = [schools, activeSchools, students, teachers].find(({ error }) => error);
    if (failedQuery?.error) throw failedQuery.error;

    return {
      schools: schools.count ?? 0,
      activeSchools: activeSchools.count ?? 0,
      students: students.count ?? 0,
      teachers: teachers.count ?? 0,
      classes: 0,
      enrollments: 0,
    };
  }

  if (!schoolId) {
    throw new Error('Esta conta não está associada a uma escola.');
  }

  const studentQuery = supabase
    .from('students')
    .select('id', { count: 'exact', head: true })
    .eq('active', true);
  const teacherQuery = supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'teacher')
    .eq('active', true);
  const classQuery = supabase
    .from('classes')
    .select('id', { count: 'exact', head: true })
    .eq('active', true);
  const enrollmentQuery = supabase
    .from('enrollments')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active');

  const [students, teachers, classes, enrollments] = await Promise.all([
    schoolId ? studentQuery.eq('school_id', schoolId) : studentQuery,
    schoolId ? teacherQuery.eq('school_id', schoolId) : teacherQuery,
    schoolId ? classQuery.eq('school_id', schoolId) : classQuery,
    schoolId ? enrollmentQuery.eq('school_id', schoolId) : enrollmentQuery,
  ]);

  const failedQuery = [students, teachers, classes, enrollments].find(({ error }) => error);
  if (failedQuery?.error) throw failedQuery.error;

  return {
    schools: 0,
    activeSchools: 0,
    students: students.count ?? 0,
    teachers: teachers.count ?? 0,
    classes: classes.count ?? 0,
    enrollments: enrollments.count ?? 0,
  };
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Não foi possível carregar os dados do painel.';
}

export default function AdminDashboard() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const session = useAuthStore((state) => state.session);
  const role = useAuthStore((state) => state.profile?.role);
  const profile = useAuthStore((state) => state.profile);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const schoolId = profile?.school_id ?? null;

  useEffect(() => {
    if (
      !session
      || !role
      || role === 'finance'
      || (role !== 'super_admin' && !schoolId)
    ) return;
    let active = true;

    void loadDashboardStats(schoolId, role === 'super_admin')
      .then((result) => {
        if (active) {
          setStats(result);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });

    return () => {
      active = false;
    };
  }, [role, schoolId, refreshKey, session]);

  function refresh() {
    setRefreshing(true);
    setError(null);
    setRefreshKey((key) => key + 1);
  }

  const schoolCards = [
    { label: 'Alunos ativos', value: stats?.students, accent: '#2563eb' },
    { label: 'Professores', value: stats?.teachers, accent: '#7c3aed' },
    { label: 'Turmas ativas', value: stats?.classes, accent: '#0891b2' },
    { label: 'Matrículas ativas', value: stats?.enrollments, accent: '#16a34a' },
  ];
  const systemCards = [
    { label: 'Escolas geridas', value: stats?.schools, accent: '#0f766e' },
    { label: 'Escolas ativas', value: stats?.activeSchools, accent: '#16a34a' },
    { label: 'Alunos registados', value: stats?.students, accent: '#2563eb' },
    { label: 'Professores ativos', value: stats?.teachers, accent: '#7c3aed' },
  ];
  const cards = role === 'super_admin' ? systemCards : schoolCards;
  const dashboardNavigation = role === 'super_admin'
    ? [schoolManagementItem, userManagementItem]
    : role === 'secretary'
      ? secretaryNavigationItems
      : role === 'finance'
        ? financeNavigationItems
        : navigationItems;
  const visibleCards = role === 'secretary'
    ? cards.filter((card) => card.label !== 'Professores')
    : cards;
  const showStats = role !== 'finance';

  return (
    <Can role={['admin', 'super_admin', 'secretary', 'finance']} currentRole={role}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>gestEscola</Text>
            <Text style={styles.title}>
              {role === 'super_admin'
                ? 'Gestão do sistema'
                : role === 'secretary'
                  ? 'Painel da secretaria'
                  : role === 'finance'
                    ? 'Painel financeiro'
                    : 'Painel administrativo'}
            </Text>
            <Text style={styles.subtitle}>
              {role === 'super_admin'
                ? 'Acompanhe os dados globais e administre instituições, acessos e estados das escolas.'
                : role === 'secretary'
                  ? 'Gira os cadastros escolares, os vínculos familiares e as matrículas.'
                  : role === 'finance'
                    ? 'Registe entradas e despesas, acompanhe o saldo e emita recibos.'
                    : `Olá, ${profile?.full_name ?? 'administrador'}. Veja o resumo da gestão escolar.`}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Atualizar indicadores"
              disabled={refreshing}
              onPress={refresh}
              style={styles.refreshButton}
            >
              <Text style={styles.refreshText}>{refreshing ? 'Atualizando…' : 'Atualizar'}</Text>
            </TouchableOpacity>
            <SignOutButton />
          </View>
        </View>

        {showStats && (
          <Text style={styles.sectionTitle}>
            {role === 'super_admin' ? 'Indicadores globais do sistema' : 'Visão geral da escola'}
          </Text>
        )}
        {error && (
          <View accessibilityRole="alert" style={styles.errorBox}>
            <Text style={styles.errorTitle}>Não foi possível carregar o painel</Text>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={refresh}>
              <Text style={styles.retryText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        )}

        {showStats && <View style={styles.grid}>
          {visibleCards.map((card) => (
            <View key={card.label} style={styles.card}>
              <View style={[styles.cardAccent, { backgroundColor: card.accent }]} />
              <Text style={styles.cardLabel}>{card.label}</Text>
              {stats ? (
                <Text style={styles.cardValue}>{card.value}</Text>
              ) : error ? (
                <Text style={styles.cardValue}>—</Text>
              ) : (
                <ActivityIndicator color={card.accent} style={styles.cardLoader} />
              )}
            </View>
          ))}
        </View>}

        {showStats && !error && stats && (
          <Text style={styles.caption}>
            {role === 'super_admin'
              ? 'Alunos registados inclui todas as fichas; professores ativos considera apenas contas ativas.'
              : 'Os indicadores mostram apenas os dados da sua escola.'}
          </Text>
        )}

        <Text style={styles.sectionTitle}>
          {role === 'finance'
            ? 'Finanças'
            : role === 'super_admin'
              ? 'Central de administração do sistema'
              : 'Gestão escolar'}
        </Text>
        <View style={styles.navigation}>
          {dashboardNavigation.map((item) => (
            <Link key={item.href} href={item.href} asChild>
              <Pressable accessibilityRole="link">
                <View style={[styles.card, styles.navigationCard]}>
                  <View style={[styles.cardAccent, { backgroundColor: item.accent }]} />
                  <Text style={styles.navigationTitle}>{item.label}</Text>
                  <Text style={styles.navigationDescription}>{item.description}</Text>
                </View>
              </Pressable>
            </Link>
          ))}
        </View>
      </ScrollView>
    </Can>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingBottom: 36, gap: 20 },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 12,
    },
    headerActions: { alignItems: 'flex-end', gap: 8, marginTop: 22 },
    heading: { flex: 1, gap: 6 },
    eyebrow: { color: colors.primary, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
    title: { color: colors.text, fontSize: 26, fontWeight: '800' },
    subtitle: { color: colors.muted, fontSize: 15, lineHeight: 21 },
    refreshButton: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
    },
    refreshText: { color: colors.primaryStrong, fontWeight: '700' },
    sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
      flexGrow: 1,
      flexBasis: '46%',
      minWidth: 145,
      minHeight: 128,
      padding: 16,
      gap: 12,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardAccent: { width: 30, height: 4, borderRadius: 2 },
    cardLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
    cardValue: { color: colors.text, fontSize: 30, fontWeight: '800' },
    cardLoader: { alignSelf: 'flex-start', marginTop: 4 },
    errorBox: {
      gap: 8,
      padding: 16,
      borderRadius: 12,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errorTitle: { color: colors.danger, fontWeight: '700' },
    errorText: { color: colors.danger, lineHeight: 20 },
    retryText: { color: colors.danger, fontWeight: '700', marginTop: 4 },
    caption: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    navigation: { gap: 12 },
    navigationCard: { minHeight: 110 },
    navigationTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    navigationDescription: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  });
}
