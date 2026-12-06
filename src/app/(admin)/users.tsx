import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { userSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type UserProfile = Database['public']['Tables']['profiles']['Row'];
type InviteRole = 'admin' | 'secretary' | 'finance' | 'teacher' | 'student' | 'parent';

const roleOptions: { value: InviteRole; label: string }[] = [
  { value: 'admin', label: 'Administrador' },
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
  const [inviteRole, setInviteRole] = useState<InviteRole>('student');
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

  async function inviteUser() {
    setError(null);
    setNotice(null);
    if (!profile?.school_id) {
      setError('Esta conta não está associada a uma escola. Selecione uma escola antes de convidar usuários.');
      return;
    }

    const parsed = userSchema.safeParse({
      email: email.trim().toLowerCase(),
      full_name: fullName,
      role: inviteRole,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira nome, e-mail e perfil.');
      return;
    }

    setSaving(true);
    const { data, error: inviteError } = await getSupabase().functions.invoke('gestescola-send-invite', {
      body: { ...parsed.data, school_id: profile.school_id },
    });
    setSaving(false);
    if (inviteError) {
      setError(inviteError.message);
      return;
    }

    setFullName('');
    setEmail('');
    setNotice(data?.message ?? 'Convite enviado. O usuário receberá um e-mail para ativar a conta.');
    setRefreshKey((key) => key + 1);
  }

  const role = profile?.role;
  const availableRoleOptions = role === 'secretary'
    ? roleOptions.filter((option) => option.value === 'student' || option.value === 'parent')
    : roleOptions;
  return (
    <Can role={['admin', 'secretary']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Usuários</Text>
          <Text style={styles.subtitle}>Convide pessoas e acompanhe os perfis da escola.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Convidar usuário</Text>
          <TextField label="Nome completo" value={fullName} onChangeText={setFullName} placeholder="Nome da pessoa" />
          <TextField label="E-mail" value={email} onChangeText={setEmail} placeholder="pessoa@escola.com" keyboardType="email-address" />
          <ChoiceChips label="Perfil de acesso" value={inviteRole} options={availableRoleOptions} onChange={setInviteRole} />
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Enviar convite" loading={saving} onPress={() => { void inviteUser(); }} />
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
  muted: { color: '#64748b', fontSize: 14 },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#dbeafe' },
  badgeText: { color: '#1d4ed8', fontSize: 12, fontWeight: '700' },
  inactive: { color: '#b45309', fontSize: 12, fontWeight: '700' },
});
