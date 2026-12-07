import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { announcementSchema } from '@/lib/validators';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Database } from '@/types/database';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Announcement = Database['public']['Tables']['announcements']['Row'];
type SchoolClass = Database['public']['Tables']['classes']['Row'];
type Audience = 'all' | 'admin' | 'teacher' | 'student' | 'parent' | 'class';

const audienceOptions: { value: Audience; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'teacher', label: 'Professores' },
  { value: 'student', label: 'Alunos' },
  { value: 'parent', label: 'Responsáveis' },
  { value: 'class', label: 'Uma turma' },
];

export function AnnouncementsManager() {
  const styles = useThemedStyles(baseStyles);
  const profile = useAuthStore((state) => state.profile);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [classId, setClassId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const client = getSupabase();
    void Promise.all([
      client
        .from('announcements')
        .select('id, school_id, author_id, title, body, audience, class_id, active, created_at')
        .eq('active', true)
        .order('created_at', { ascending: false }),
      client
        .from('classes')
        .select('id, school_id, name, grade_level, academic_year, shift, homeroom_teacher_id, active, created_at')
        .eq('active', true)
        .order('name'),
    ]).then(([announcementResult, classResult]) => {
      if (!active) return;
      if (announcementResult.error) setError(announcementResult.error.message);
      else setAnnouncements(announcementResult.data ?? []);
      if (classResult.error) setError(classResult.error.message);
      else setClasses(classResult.data ?? []);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar comunicações.');
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [refreshKey]);

  async function publish() {
    setError(null);
    setNotice(null);
    if (!profile?.school_id) {
      setError('Associe esta conta a uma escola antes de publicar comunicações.');
      return;
    }

    const parsed = announcementSchema.safeParse({
      title,
      body,
      audience,
      ...(audience === 'class' ? { class_id: classId } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados da comunicação.');
      return;
    }

    setSaving(true);
    try {
      const client = getSupabase();
      const { data: authorizedSchoolId, error: authorizationError } = await client.rpc('auth_school_id');
      if (authorizationError) throw new Error(authorizationError.message);
      if (!authorizedSchoolId) {
        throw new Error('A instituição está inativa ou a sessão não tem uma escola ativa. Termine sessão e entre novamente ou contacte o superadmin.');
      }
      if (authorizedSchoolId !== profile.school_id) {
        throw new Error('A escola da sessão não corresponde ao perfil. Termine sessão e entre novamente.');
      }

      const { error: insertError } = await client.from('announcements').insert({
        school_id: authorizedSchoolId,
        author_id: profile.id,
        title: parsed.data.title,
        body: parsed.data.body,
        audience: parsed.data.audience,
        class_id: parsed.data.audience === 'class' ? parsed.data.class_id ?? null : null,
      });
      if (insertError) throw new Error(insertError.message);

      setTitle('');
      setBody('');
      setClassId('');
      setAudience('all');
      setNotice('Comunicação publicada.');
      setRefreshKey((key) => key + 1);
    } catch (publishError: unknown) {
      setError(publishError instanceof Error ? publishError.message : 'Falha ao publicar a comunicação.');
    } finally {
      setSaving(false);
    }
  }

  const allowedRoles = profile?.role === 'teacher'
    ? ['teacher'] as const
    : ['admin', 'super_admin', 'teacher'] as const;

  return (
    <Can role={[...allowedRoles]} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Comunicações</Text>
          <Text style={styles.subtitle}>Publique avisos para a comunidade escolar.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Nova comunicação</Text>
          <TextField label="Título" value={title} onChangeText={setTitle} placeholder="Assunto do aviso" />
          <TextField label="Mensagem" value={body} onChangeText={setBody} placeholder="Escreva os detalhes do aviso" multiline />
          <ChoiceChips label="Público" value={audience} options={audienceOptions} onChange={setAudience} />
          {audience === 'class' && (
            <View style={styles.options}>
              <Text style={styles.label}>Selecione a turma</Text>
              {classes.map((item) => (
                <Text
                  key={item.id}
                  onPress={() => setClassId(item.id)}
                  style={[styles.option, classId === item.id && styles.optionSelected]}
                >
                  {item.name} · {item.academic_year}{classId === item.id ? '  ✓' : ''}
                </Text>
              ))}
              {classes.length === 0 && <Text style={styles.muted}>Nenhuma turma ativa disponível.</Text>}
            </View>
          )}
          {error && <InlineMessage>{error}</InlineMessage>}
          {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
          <PrimaryButton label="Publicar aviso" loading={saving} onPress={() => { void publish(); }} />
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Avisos recentes</Text>
          <Text onPress={() => { setLoading(true); setRefreshKey((key) => key + 1); }} style={styles.refresh}>
            Atualizar
          </Text>
        </View>
        {loading && <Text style={styles.muted}>Carregando comunicações…</Text>}
        {!loading && announcements.length === 0 && <Text style={styles.muted}>Nenhum aviso publicado.</Text>}
        {announcements.map((item) => (
          <View key={item.id} style={styles.announcement}>
            <View style={styles.announcementMeta}>
              <Text style={styles.audience}>{audienceLabel(item.audience)}</Text>
              <Text style={styles.muted}>{new Date(item.created_at).toLocaleDateString()}</Text>
            </View>
            <Text style={styles.announcementTitle}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        ))}
      </ScrollView>
    </Can>
  );
}

function audienceLabel(audience: string) {
  const labels: Record<string, string> = {
    all: 'Todos',
    admin: 'Administradores',
    teacher: 'Professores',
    student: 'Alunos',
    parent: 'Responsáveis',
    class: 'Turma',
  };
  return labels[audience] ?? audience;
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 18 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', marginTop: 5, lineHeight: 20 },
  form: { padding: 16, gap: 14, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  sectionTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  label: { color: '#334155', fontSize: 14, fontWeight: '600' },
  options: { gap: 8 },
  option: { color: '#334155', padding: 11, backgroundColor: '#f1f5f9', borderRadius: 8 },
  optionSelected: { color: '#fff', backgroundColor: '#2563eb', fontWeight: '700' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refresh: { color: '#2563eb', fontWeight: '700' },
  announcement: { gap: 8, padding: 16, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  announcementMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  audience: { color: '#1d4ed8', fontWeight: '700', fontSize: 13 },
  announcementTitle: { color: '#0f172a', fontSize: 17, fontWeight: '700' },
  body: { color: '#475569', fontSize: 14, lineHeight: 21 },
  muted: { color: '#64748b', fontSize: 14 },
});
