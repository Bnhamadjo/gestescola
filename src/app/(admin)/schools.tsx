import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSchoolLifecycleLabel, SCHOOL_LIFECYCLE_OPTIONS, type SchoolLifecycleStatus } from '@/lib/schoolLifecycle';
import { getSupabase } from '@/lib/supabase';
import { schoolAdminCreationSchema, schoolSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database } from '@/types/database';

type School = Database['public']['Tables']['schools']['Row'];
type SchoolAdmin = Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'school_id' | 'full_name' | 'email' | 'active'>;

const lifecycleActionLabels: Record<SchoolLifecycleStatus, string> = {
  active: 'Reativar instituição',
  hibernated: 'Hibernar',
  cancelled: 'Cancelar instituição',
  suppressed: 'Suprimir / arquivar',
};

export default function SchoolsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolAdmins, setSchoolAdmins] = useState<Map<string, SchoolAdmin[]>>(new Map());
  const [schoolName, setSchoolName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [adminSchoolId, setAdminSchoolId] = useState<string | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [creatingSchool, setCreatingSchool] = useState(false);
  const [creatingAdminSchoolId, setCreatingAdminSchoolId] = useState<string | null>(null);
  const [pendingLifecycle, setPendingLifecycle] = useState<{ schoolId: string; status: SchoolLifecycleStatus } | null>(null);
  const [updatingLifecycleSchoolId, setUpdatingLifecycleSchoolId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (profile?.role !== 'super_admin') return;
    let active = true;
    async function loadSchools() {
      const [schoolResult, adminResult] = await Promise.all([
        getSupabase()
          .from('schools')
          .select('id, name, cnpj, address, phone, logo_url, plan, active, lifecycle_status, min_grade, min_attendance, grade_edit_days, created_at, card_primary_color, card_secondary_color, card_layout, card_fields')
          .order('name'),
        getSupabase()
          .from('profiles')
          .select('id, school_id, full_name, email, active')
          .eq('role', 'admin')
          .order('full_name'),
      ]);
      if (schoolResult.error) throw schoolResult.error;
      if (adminResult.error) throw adminResult.error;
      if (!active) return;

      const groupedAdmins = new Map<string, SchoolAdmin[]>();
      for (const schoolAdmin of adminResult.data ?? []) {
        if (!schoolAdmin.school_id) continue;
        const admins = groupedAdmins.get(schoolAdmin.school_id) ?? [];
        admins.push(schoolAdmin);
        groupedAdmins.set(schoolAdmin.school_id, admins);
      }
      setSchools(schoolResult.data ?? []);
      setSchoolAdmins(groupedAdmins);
      setError(null);
    }

    void loadSchools()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as escolas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile?.role, refreshKey]);

  async function createSchool() {
    setError(null);
    setNotice(null);
    const parsed = schoolSchema.safeParse({
      name: schoolName,
      cnpj: taxId,
      address,
      phone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da escola.');
      return;
    }

    setCreatingSchool(true);
    try {
      const { error: insertError } = await getSupabase().from('schools').insert({
        name: parsed.data.name,
        cnpj: parsed.data.cnpj || null,
        address: parsed.data.address || null,
        phone: parsed.data.phone || null,
      });
      if (insertError) throw insertError;
      setSchoolName('');
      setTaxId('');
      setAddress('');
      setPhone('');
      setNotice('Escola criada. Agora pode criar o acesso do seu administrador.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : 'Falha ao criar a escola.');
    } finally {
      setCreatingSchool(false);
    }
  }

  async function createSchoolAdmin() {
    setError(null);
    setNotice(null);
    if (!adminSchoolId) {
      setError('Selecione uma escola para criar o acesso do administrador.');
      return;
    }
    const school = schools.find((item) => item.id === adminSchoolId);
    if (!school || !school.active || school.lifecycle_status !== 'active') {
      setError('Só é possível criar acessos para uma instituição ativa.');
      return;
    }
    const parsed = schoolAdminCreationSchema.safeParse({
      full_name: adminName,
      email: adminEmail.trim().toLowerCase(),
      password: adminPassword,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira o nome, o e-mail e a senha inicial.');
      return;
    }

    setCreatingAdminSchoolId(adminSchoolId);
    try {
      const { data, error: inviteError } = await getSupabase().functions.invoke<{
        id: string;
        message: string;
      }>('gestescola-create-user', {
        body: { ...parsed.data, school_id: adminSchoolId },
      });
      if (inviteError) throw inviteError;
      if (!data?.id) throw new Error('O serviço não confirmou a criação do acesso.');
      setAdminName('');
      setAdminEmail('');
      setAdminPassword('');
      setAdminSchoolId(null);
      setNotice(data.message || 'Acesso criado. Entregue a senha ao administrador por um canal seguro.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (inviteError: unknown) {
      setError(inviteError instanceof Error ? inviteError.message : 'Falha ao criar o acesso do administrador.');
    } finally {
      setCreatingAdminSchoolId(null);
    }
  }

  async function updateSchoolLifecycle() {
    if (!pendingLifecycle) return;
    const pending = pendingLifecycle;
    const school = schools.find((item) => item.id === pending.schoolId);
    setError(null);
    setNotice(null);
    setUpdatingLifecycleSchoolId(pending.schoolId);
    try {
      const { error: updateError } = await getSupabase().rpc('gestescola_set_school_lifecycle', {
        p_school_id: pending.schoolId,
        p_status: pending.status,
        p_reason: null,
      });
      if (updateError) throw updateError;

      setPendingLifecycle(null);
      if (pending.status !== 'active' && adminSchoolId === pending.schoolId) {
        setAdminSchoolId(null);
      }
      setNotice(
        `${school?.name ?? 'Instituição'}: estado atualizado para ${getSchoolLifecycleLabel(pending.status)}. Os dados foram preservados.`,
      );
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (updateError: unknown) {
      setError(updateError instanceof Error ? updateError.message : 'Falha ao atualizar o estado da instituição.');
    } finally {
      setUpdatingLifecycleSchoolId(null);
    }
  }

  return (
    <Can role={['super_admin']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Gestão de escolas</Text>
          <Text style={styles.subtitle}>
            Crie escolas, os acessos dos administradores e controle o ciclo de vida das instituições. Hibernar, cancelar ou suprimir bloqueia o acesso, mas preserva todos os dados e permite reativação.
          </Text>
        </View>

        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Criar escola</Text>
          <TextField label="Nome da escola" value={schoolName} onChangeText={setSchoolName} placeholder="Ex.: Colégio ..." />
          <TextField label="Identificação fiscal (opcional)" value={taxId} onChangeText={setTaxId} placeholder="NIF ou outro identificador" />
          <TextField label="Endereço (opcional)" value={address} onChangeText={setAddress} placeholder="Cidade, bairro, rua" />
          <TextField label="Telefone (opcional)" value={phone} onChangeText={setPhone} placeholder="+..." keyboardType="phone-pad" />
          <PrimaryButton label="Criar escola" loading={creatingSchool} onPress={() => { void createSchool(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Escolas cadastradas</Text>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={loading}
            onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}
          >
            <Text style={styles.refresh}>{loading ? 'A atualizar…' : 'Atualizar'}</Text>
          </TouchableOpacity>
        </View>

        {loading && <Text style={styles.muted}>Carregando escolas…</Text>}
        {!loading && schools.length === 0 && !error && (
          <Text style={styles.empty}>Ainda não há escolas. Crie a primeira acima.</Text>
        )}
        {schools.map((school) => {
          const admins = schoolAdmins.get(school.id) ?? [];
          const isCreatingAdmin = creatingAdminSchoolId === school.id;
          return (
            <View key={school.id} style={styles.schoolCard}>
              <View style={styles.schoolHeading}>
                <View style={styles.schoolCopy}>
                  <Text style={styles.schoolName}>{school.name}</Text>
                  {school.cnpj ? <Text style={styles.muted}>Identificação fiscal: {school.cnpj}</Text> : null}
                  {school.address ? <Text style={styles.muted}>{school.address}</Text> : null}
                  {school.phone ? <Text style={styles.muted}>{school.phone}</Text> : null}
                </View>
                <Text style={[styles.status, school.lifecycle_status === 'active' ? styles.active : styles.inactive]}>
                  {getSchoolLifecycleLabel(school.lifecycle_status)}
                </Text>
              </View>

              <Text style={styles.sectionLabel}>Ações da instituição</Text>
              <View style={styles.lifecycleActions}>
                {SCHOOL_LIFECYCLE_OPTIONS
                  .filter((option) => option.value !== school.lifecycle_status)
                  .map((option) => (
                    <TouchableOpacity
                      key={option.value}
                      accessibilityRole="button"
                      disabled={updatingLifecycleSchoolId !== null}
                      onPress={() => {
                        setError(null);
                        setNotice(null);
                        setPendingLifecycle({ schoolId: school.id, status: option.value });
                      }}
                      style={[
                        styles.lifecycleButton,
                        (option.value === 'cancelled' || option.value === 'suppressed')
                          && styles.lifecycleDangerButton,
                      ]}
                    >
                      <Text
                        style={[
                          styles.lifecycleButtonText,
                          (option.value === 'cancelled' || option.value === 'suppressed')
                            && styles.lifecycleDangerButtonText,
                        ]}
                      >
                        {lifecycleActionLabels[option.value]}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>
              {pendingLifecycle?.schoolId === school.id && (
                <View style={styles.inviteForm}>
                  <InlineMessage variant="info">
                    {pendingLifecycle.status === 'active'
                      ? 'A instituição voltará a permitir acesso às contas associadas.'
                      : 'O acesso das contas associadas será bloqueado. Nenhum dado será apagado e o superadmin poderá reativar a instituição.'}
                  </InlineMessage>
                  <PrimaryButton
                    label={`Confirmar: ${getSchoolLifecycleLabel(pendingLifecycle.status)}`}
                    loading={updatingLifecycleSchoolId === school.id}
                    disabled={updatingLifecycleSchoolId !== null}
                    onPress={() => { void updateSchoolLifecycle(); }}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={updatingLifecycleSchoolId !== null}
                    onPress={() => setPendingLifecycle(null)}
                  >
                    <Text style={styles.refresh}>Cancelar alteração</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.sectionLabel}>Administradores</Text>
              {admins.length === 0 ? (
                <Text style={styles.muted}>Nenhum administrador atribuído.</Text>
              ) : admins.map((admin) => (
                <View key={admin.id} style={styles.adminRow}>
                  <View style={styles.schoolCopy}>
                    <Text style={styles.adminName}>{admin.full_name}</Text>
                    <Text style={styles.muted}>{admin.email ?? 'E-mail não informado'}</Text>
                  </View>
                  {!admin.active && <Text style={styles.inactiveText}>Inativo</Text>}
                </View>
              ))}

              <TouchableOpacity
                accessibilityRole="button"
                disabled={
                  creatingAdminSchoolId !== null
                  || updatingLifecycleSchoolId !== null
                  || !school.active
                  || school.lifecycle_status !== 'active'
                }
                onPress={() => {
                  setAdminSchoolId(adminSchoolId === school.id ? null : school.id);
                  setAdminName('');
                  setAdminEmail('');
                  setAdminPassword('');
                  setError(null);
                  setNotice(null);
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {adminSchoolId === school.id ? 'Cancelar' : 'Criar acesso de administrador'}
                </Text>
              </TouchableOpacity>

              {adminSchoolId === school.id && (
                <View style={styles.inviteForm}>
                  <TextField label="Nome completo" value={adminName} onChangeText={setAdminName} placeholder="Nome do administrador" />
                  <TextField label="E-mail" value={adminEmail} onChangeText={setAdminEmail} placeholder="admin@escola..." keyboardType="email-address" />
                  <TextField
                    label="Senha inicial (mínimo 12 caracteres)"
                    value={adminPassword}
                    onChangeText={setAdminPassword}
                    placeholder="Defina uma senha forte"
                    secureTextEntry
                  />
                  <Text style={styles.muted}>
                    Não será enviado e-mail. O endereço será marcado como confirmado; entregue a senha ao administrador por um canal seguro.
                  </Text>
                  <PrimaryButton
                    label="Criar acesso"
                    loading={isCreatingAdmin}
                    disabled={creatingAdminSchoolId !== null}
                    onPress={() => { void createSchoolAdmin(); }}
                  />
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 16 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 13, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  schoolCard: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  schoolHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  schoolCopy: { flex: 1, gap: 4 },
  schoolName: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  status: { fontSize: 12, fontWeight: '700' },
  active: { color: '#15803d' },
  inactive: { color: '#b45309' },
  sectionLabel: { color: '#334155', fontWeight: '700', marginTop: 4 },
  adminRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  adminName: { color: '#0f172a', fontWeight: '600' },
  inactiveText: { color: '#b45309', fontSize: 12, fontWeight: '700' },
  lifecycleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lifecycleButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#eff6ff' },
  lifecycleButtonText: { color: '#1d4ed8', fontWeight: '700' },
  lifecycleDangerButton: { backgroundColor: '#fef2f2' },
  lifecycleDangerButtonText: { color: '#b91c1c' },
  secondaryButton: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#eff6ff' },
  secondaryButtonText: { color: '#1d4ed8', fontWeight: '700' },
  inviteForm: { gap: 12, paddingTop: 4 },
  refresh: { color: '#2563eb', fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
  empty: { color: '#64748b', paddingVertical: 12 },
});
