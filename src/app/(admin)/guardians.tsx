import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { getSupabase } from '@/lib/supabase';
import { guardianSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Profile = Database['public']['Tables']['profiles']['Row'];
type Student = Pick<Database['public']['Tables']['students']['Row'], 'id' | 'school_id' | 'full_name' | 'email' | 'active'>;
type Guardian = Database['public']['Tables']['guardians']['Row'];
type GuardianListItem = Guardian & { parentName: string; studentName: string };

export default function GuardiansScreen() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const schoolId = profile?.school_id ?? null;
  const [parents, setParents] = useState<Profile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [links, setLinks] = useState<GuardianListItem[]>([]);
  const [parentSearch, setParentSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [parentId, setParentId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [relationship, setRelationship] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const schoolError = !schoolId
    ? 'Esta conta não está associada a uma escola. O cadastro de vínculos precisa de uma conta da escola.'
    : null;

  const filteredParents = useMemo(() => {
    const search = parentSearch.trim().toLocaleLowerCase();
    return parents.filter((item) => !search || item.full_name.toLocaleLowerCase().includes(search)).slice(0, 5);
  }, [parentSearch, parents]);

  const filteredStudents = useMemo(() => {
    const search = studentSearch.trim().toLocaleLowerCase();
    return students.filter((item) => !search || item.full_name.toLocaleLowerCase().includes(search)).slice(0, 5);
  }, [studentSearch, students]);

  useEffect(() => {
    if (!schoolId) return;
    const currentSchoolId = schoolId;
    let active = true;
    async function load() {
      const [parentResult, studentResult, guardianResult] = await Promise.all([
        getSupabase().from('profiles')
          .select('id, school_id, role, full_name, email, active')
          .eq('school_id', currentSchoolId)
          .eq('role', 'parent')
          .eq('active', true)
          .order('full_name'),
        getSupabase().from('students')
          .select('id, school_id, full_name, email, active')
          .eq('school_id', currentSchoolId)
          .eq('active', true)
          .order('full_name'),
        getSupabase().from('guardians')
          .select('id, parent_id, student_id, relationship, created_at')
          .order('created_at', { ascending: false }),
      ]);
      if (parentResult.error) throw parentResult.error;
      if (studentResult.error) throw studentResult.error;
      if (guardianResult.error) throw guardianResult.error;
      if (!active) return;

      const profilesById = new Map(
        [...(parentResult.data ?? []), ...(studentResult.data ?? [])].map((item) => [item.id, item.full_name])
      );
      setParents(parentResult.data ?? []);
      setStudents(studentResult.data ?? []);
      setLinks((guardianResult.data ?? []).map((link) => ({
        ...link,
        parentName: profilesById.get(link.parent_id) ?? 'Responsável indisponível',
        studentName: profilesById.get(link.student_id) ?? 'Aluno indisponível',
      })));
      setError(null);
    }

    void load()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar vínculos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [schoolId, refreshKey]);

  async function createLink() {
    setError(null);
    setNotice(null);
    const parsed = guardianSchema.safeParse({ parent_id: parentId, student_id: studentId, relationship });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Selecione o responsável, o aluno e informe o vínculo.');
      return;
    }
    if (
      !parents.some((item) => item.id === parsed.data.parent_id)
      || !students.some((item) => item.id === parsed.data.student_id)
    ) {
      setError('Selecione um responsável e um aluno da lista desta escola.');
      return;
    }

    setSaving(true);
    try {
      const client = getSupabase();
      const { data: authorizedSchoolId, error: authorizationError } = await client.rpc('auth_school_id');
      if (authorizationError) throw new Error(authorizationError.message);
      if (!authorizedSchoolId || authorizedSchoolId !== schoolId) {
        setError('A conta não tem acesso ativo à escola selecionada. Termine sessão e entre novamente ou contacte o superadmin.');
        return;
      }

      const { error: saveError } = await client.from('guardians').insert(parsed.data);
      if (saveError) {
        const message = saveError.code === '23505'
          ? 'Este responsável já está vinculado a este aluno.'
          : saveError.code === '23503'
            ? 'O responsável ou o aluno já não está disponível nesta escola. Atualize a lista e tente novamente.'
            : saveError.code === '42501'
              ? 'A sessão não tem autorização para criar este vínculo. Verifique a escola e o perfil da conta.'
              : saveError.message;
        setError(message);
        return;
      }

      setParentId('');
      setStudentId('');
      setParentSearch('');
      setStudentSearch('');
      setRelationship('');
      setNotice('Vínculo familiar criado.');
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao criar vínculo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Can role={['admin', 'secretary']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Vínculos familiares</Text>
          <Text style={styles.subtitle}>Associe responsáveis aos alunos para liberar o acompanhamento escolar.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Novo vínculo</Text>
          <TextField
            label="Buscar responsável"
            value={parentSearch}
            onChangeText={(value) => { setParentSearch(value); setParentId(''); }}
            placeholder="Digite o nome"
          />
          {filteredParents.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: parentId === item.id }}
              onPress={() => { setParentId(item.id); setParentSearch(item.full_name); }}
              style={[styles.option, parentId === item.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, parentId === item.id && styles.optionTextSelected]}>{item.full_name}</Text>
            </TouchableOpacity>
          ))}
          {parentSearch.trim().length > 0 && filteredParents.length === 0 && (
            <Text style={styles.muted}>Nenhum responsável corresponde à pesquisa.</Text>
          )}
          <TextField
            label="Buscar aluno"
            value={studentSearch}
            onChangeText={(value) => { setStudentSearch(value); setStudentId(''); }}
            placeholder="Digite o nome"
          />
          {filteredStudents.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: studentId === item.id }}
              onPress={() => { setStudentId(item.id); setStudentSearch(item.full_name); }}
              style={[styles.option, studentId === item.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, studentId === item.id && styles.optionTextSelected]}>{item.full_name}</Text>
            </TouchableOpacity>
          ))}
          {studentSearch.trim().length > 0 && filteredStudents.length === 0 && (
            <Text style={styles.muted}>Nenhum aluno corresponde à pesquisa.</Text>
          )}
          <TextField
            label="Parentesco ou vínculo"
            value={relationship}
            onChangeText={setRelationship}
            placeholder="Ex.: mãe, pai, tutor"
          />
          {(error || schoolError) && <InlineMessage>{error ?? schoolError}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          {parents.length === 0 && <Text style={styles.muted}>Cadastre um usuário com perfil de responsável antes de criar vínculos.</Text>}
          {students.length === 0 && <Text style={styles.muted}>Cadastre alunos antes de criar vínculos.</Text>}
          <PrimaryButton label="Criar vínculo" loading={saving} onPress={() => { void createLink(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Vínculos cadastrados</Text>
          <TouchableOpacity onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>
            <Text style={styles.refresh}>Atualizar</Text>
          </TouchableOpacity>
        </View>
        {schoolId && loading && <Text style={styles.muted}>Carregando vínculos…</Text>}
        {!loading && links.length === 0 && !error && !schoolError && <Text style={styles.muted}>Nenhum vínculo cadastrado.</Text>}
        {links.map((link) => (
          <View key={link.id} style={styles.item}>
            <Text style={styles.itemTitle}>{link.studentName}</Text>
            <Text style={styles.muted}>Responsável: {link.parentName}</Text>
            <Text style={styles.muted}>Vínculo: {link.relationship}</Text>
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  option: { padding: 11, borderRadius: 9, backgroundColor: '#f1f5f9' },
  optionSelected: { backgroundColor: '#2563eb' },
  optionText: { color: '#334155', fontSize: 14 },
  optionTextSelected: { color: '#fff', fontWeight: '700' },
  item: { gap: 5, padding: 15, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  itemTitle: { color: '#0f172a', fontWeight: '700', fontSize: 16 },
  muted: { color: '#64748b', fontSize: 14 },
});
