import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { profileUpdateSchema, schoolUserCreationSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { AppRole } from '@/types/app';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type UserProfile = Database['public']['Tables']['profiles']['Row'];
type SchoolUserRole = 'secretary' | 'finance' | 'teacher' | 'student' | 'parent';
type School = Pick<Database['public']['Tables']['schools']['Row'], 'id' | 'name'>;

const roleOptions: { value: SchoolUserRole; label: string }[] = [
  { value: 'secretary', label: 'Secretaria' },
  { value: 'finance', label: 'Finanças' },
  { value: 'teacher', label: 'Professor' },
  { value: 'student', label: 'Aluno' },
  { value: 'parent', label: 'Responsável' },
];

const editableRoleOptions: { value: AppRole; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  ...roleOptions,
];

export default function UsersScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<SchoolUserRole>('secretary');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<AppRole>('student');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadUsers() {
      if (!profile) return;
      if (profile.role !== 'super_admin' && !profile.school_id) {
        throw new Error('Esta conta não está associada a uma escola.');
      }

      const supabase = getSupabase();
      let query = supabase
        .from('profiles')
        .select('id, school_id, role, full_name, email, active');
      if (profile.role !== 'super_admin' && profile.school_id) {
        query = query.eq('school_id', profile.school_id);
      }

      const [profilesResult, schoolsResult] = await Promise.all([
        query.order('full_name'),
        profile.role === 'super_admin'
          ? supabase.from('schools').select('id, name').order('name')
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (profilesResult.error) throw profilesResult.error;
      if (schoolsResult.error) throw schoolsResult.error;
      if (!active) return;

      setUsers(profilesResult.data ?? []);
      setSchools(schoolsResult.data ?? []);
      setError(null);
    }

    void loadUsers()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar usuários.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile, refreshKey]);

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

  function startEditing(user: UserProfile) {
    setError(null);
    setNotice(null);
    setEditingUserId(user.id);
    setEditFullName(user.full_name);
    setEditEmail(user.email ?? '');
    setEditRole(user.role);
    setEditActive(user.active);
    setEditPassword('');
  }

  async function updateUser(user: UserProfile) {
    setError(null);
    setNotice(null);
    const parsed = profileUpdateSchema.safeParse({
      user_id: user.id,
      full_name: editFullName,
      email: editEmail.trim().toLowerCase(),
      role: editRole,
      active: editActive,
      ...(editPassword ? { password: editPassword } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados do usuário.');
      return;
    }

    setUpdatingUserId(user.id);
    try {
      const { data, error: updateError } = await getSupabase().functions.invoke<{
        id: string;
        message: string;
      }>('gestescola-update-user', { body: parsed.data });
      if (updateError) throw updateError;
      if (!data?.id) throw new Error('O serviço não confirmou a atualização do usuário.');

      setEditingUserId(null);
      setEditPassword('');
      setNotice(data.message);
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (updateError: unknown) {
      setError(updateError instanceof Error ? updateError.message : 'Falha ao atualizar o usuário.');
    } finally {
      setUpdatingUserId(null);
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
    <Can role={['admin', 'secretary', 'super_admin']} currentRole={role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>{role === 'super_admin' ? 'Gestão de usuários' : 'Usuários'}</Text>
          <Text style={styles.subtitle}>
            {role === 'super_admin'
              ? 'Consulte e edite os acessos das escolas. Os superadmins não podem ser alterados nesta área.'
              : 'Crie acessos da escola e atribua o perfil adequado a cada pessoa.'}
          </Text>
        </View>

        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}

        {role !== 'super_admin' && (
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
              A conta fica ativa sem envio de convite. Partilhe a senha inicial por um canal seguro. A secretaria pode criar apenas alunos e responsáveis; só o superadmin cria administradores escolares.
            </Text>
            <PrimaryButton label="Criar usuário" loading={saving} onPress={() => { void createUser(); }} />
          </View>
        )}

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>{role === 'super_admin' ? 'Contas das escolas' : 'Perfis cadastrados'}</Text>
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
              {role === 'super_admin' && user.school_id && (
                <Text style={styles.muted}>
                  {schools.find((school) => school.id === user.school_id)?.name ?? 'Escola'}
                </Text>
              )}
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{roleLabel(user.role)}</Text>
            </View>
            {!user.active && <Text style={styles.inactive}>Inativo</Text>}
            {canEditUser(role, profile?.school_id, user) && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => editingUserId === user.id ? setEditingUserId(null) : startEditing(user)}
              >
                <Text style={styles.refresh}>{editingUserId === user.id ? 'Fechar' : 'Editar'}</Text>
              </TouchableOpacity>
            )}
            {editingUserId === user.id && (
              <View style={styles.editForm}>
                <Text style={styles.sectionTitle}>Editar acesso</Text>
                <TextField label="Nome completo" value={editFullName} onChangeText={setEditFullName} />
                <TextField label="E-mail" value={editEmail} onChangeText={setEditEmail} keyboardType="email-address" />
                <ChoiceChips
                  label="Perfil"
                  value={editRole}
                  options={role === 'super_admin' ? editableRoleOptions : roleOptions}
                  onChange={setEditRole}
                />
                <TextField
                  label="Nova senha (opcional, mínimo 12 caracteres)"
                  value={editPassword}
                  onChangeText={setEditPassword}
                  placeholder="Deixe vazio para manter a senha atual"
                  secureTextEntry
                />
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: editActive }}
                  onPress={() => setEditActive((value) => !value)}
                  style={[styles.activeToggle, editActive ? styles.activeToggleOn : styles.activeToggleOff]}
                >
                  <Text style={styles.activeToggleText}>
                    {editActive ? 'Conta ativa — toque para desativar' : 'Conta inativa — toque para ativar'}
                  </Text>
                </Pressable>
                <Text style={styles.muted}>
                  A senha atual nunca é mostrada. Alterar o perfil modifica as permissões do usuário.
                </Text>
                <PrimaryButton
                  label="Guardar alterações"
                  loading={updatingUserId === user.id}
                  onPress={() => { void updateUser(user); }}
                />
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

function canEditUser(
  currentRole: AppRole | undefined,
  schoolId: string | null | undefined,
  user: UserProfile,
) {
  if (user.role === 'super_admin' || !user.school_id) return false;
  if (currentRole === 'super_admin') return true;
  return currentRole === 'admin'
    && Boolean(schoolId)
    && user.school_id === schoolId
    && user.role !== 'admin';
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
  userCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  userCopy: { flex: 1, gap: 4 },
  editForm: { width: '100%', gap: 14, paddingTop: 12 },
  activeToggle: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1 },
  activeToggleOn: { backgroundColor: '#f0fdf4', borderColor: '#86efac' },
  activeToggleOff: { backgroundColor: '#fffbeb', borderColor: '#fcd34d' },
  activeToggleText: { color: '#0f172a', fontWeight: '700' },
  userName: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#dbeafe' },
  badgeText: { color: '#1d4ed8', fontSize: 12, fontWeight: '700' },
  inactive: { color: '#b45309', fontSize: 12, fontWeight: '700' },
});
