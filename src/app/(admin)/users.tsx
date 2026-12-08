import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { schoolUserCreationSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type UserProfile = Database['public']['Tables']['profiles']['Row'];
type SchoolUserRole = 'secretary' | 'finance' | 'teacher' | 'student' | 'parent';

const roleOptions: { value: SchoolUserRole; label: string }[] = [
  { value: 'secretary', label: 'Secretaria' },
  { value: 'finance', label: 'Finanças' },
  { value: 'teacher', label: 'Professor' },
  { value: 'student', label: 'Aluno' },
  { value: 'parent', label: 'Responsável' },
];

export default function UsersScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<SchoolUserRole>('secretary');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const query = getSupabase()
      .from('profiles')
      .select('id, school_id, role, full_name, email, active')
      .order('full_name');
    const scopedQuery = profile?.school_id ? query.eq('school_id', profile.school_id) : query;

    void Promise.resolve(scopedQuery)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setUsers(data ?? []);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar usuários.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile?.school_id, refreshKey]);

  async function createUser() {
    setError(null);
    setNotice(null);
    if (!profile?.school_id) {
      setError('Esta conta não está associada a uma escola. Selecione uma escola antes de criar usuários.');
      return;
    }

    const parsed = schoolUserCreationSchema.safeParse({
      email: email.trim().toLowerCase(),
      full_name: fullName,
      password,
      role: newUserRole,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira nome, e-mail, senha e perfil.');
      return;
    }

    setSaving(true);
    try {
      const { data, error: createError } = await getSupabase().functions.invoke<{
        id: string;
        message: string;
      }>('gestescola-create-user', {
        body: { ...parsed.data, school_id: profile.school_id },
      });
      if (createError) throw createError;
      if (!data?.id) throw new Error('O serviço não confirmou a criação do usuário.');

      setFullName('');
      setEmail('');
      setPassword('');
      setNotice(data.message);
      setRefreshKey((key) => key + 1);
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : 'Falha ao criar o usuário.');
    } finally {
      setSaving(false);
    }
  }

  const role = profile?.role;
  const availableRoleOptions = role === 'secretary'
    ? roleOptions.filter((option) => option.value === 'student' || option.value === 'parent')
    : roleOptions;
  const currentRole = availableRoleOptions.some((option) => option.value === newUserRole)
    ? newUserRole
    : availableRoleOptions[0]?.value ?? 'secretary';
  return (
    <Can role={['admin', 'secretary']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Usuários</Text>
          <Text style={styles.subtitle}>Crie acessos da escola e atribua o perfil adequado a cada pessoa.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Criar acesso</Text>
          <TextField label="Nome completo" value={fullName} onChangeText={setFullName} placeholder="Nome da pessoa" />
          <TextField label="E-mail" value={email} onChangeText={setEmail} placeholder="pessoa@escola.com" keyboardType="email-address" />
          <TextField
            label="Senha inicial (mínimo 12 caracteres)"
            value={password}
            onChangeText={setPassword}
            placeholder="Defina uma senha forte"
            secureTextEntry
          />
          <ChoiceChips label="Perfil de acesso" value={currentRole} options={availableRoleOptions} onChange={setNewUserRole} />
          <Text style={styles.muted}>
            A conta fica ativa sem envio de convite. Partilhe a senha inicial por um canal seguro. A secretaria pode criar apenas alunos e responsáveis; só o superadmin cria outros administradores.
          </Text>
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Criar usuário" loading={saving} onPress={() => { void createUser(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Perfis cadastrados</Text>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {loading && <Text style={styles.muted}>Carregando usuários…</Text>}
        {!loading && users.length === 0 && <Text style={styles.muted}>Nenhum usuário encontrado.</Text>}
        {users.map((user) => (
          <View key={user.id} style={styles.userCard}>
            <View style={styles.userCopy}>
              <Text style={styles.userName}>{user.full_name}</Text>
              <Text style={styles.muted}>{user.email ?? 'E-mail não informado'}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{roleLabel(user.role)}</Text>
            </View>
            {!user.active && <Text style={styles.inactive}>Inativo</Text>}
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

function roleLabel(role: UserProfile['role']) {
  const labels: Record<UserProfile['role'], string> = {
    super_admin: 'Superadmin',
    admin: 'Admin',
    secretary: 'Secretaria',
    finance: 'Finanças',
    teacher: 'Professor',
    student: 'Aluno',
    parent: 'Responsável',
  };
  return labels[role];
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 14, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  userCopy: { flex: 1, gap: 4 },
  userName: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#dbeafe' },
  badgeText: { color: '#1d4ed8', fontSize: 12, fontWeight: '700' },
  inactive: { color: '#b45309', fontSize: 12, fontWeight: '700' },
});
