import { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Can } from '@/components/ui/Can';
import { ChoiceChips, InlineMessage, PrimaryButton, TextField } from '@/components/ui/FormControls';
import { uploadSchoolImage } from '@/lib/schoolImages';
import { getSupabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { Database, Json } from '@/types/database';

type FieldType = Database['public']['Tables']['school_student_fields']['Row']['field_type'];
type StudentField = Database['public']['Tables']['school_student_fields']['Row'];
type School = Database['public']['Tables']['schools']['Row'];

const fieldTypeOptions: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Texto curto' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
  { value: 'select', label: 'Lista de opções' },
  { value: 'boolean', label: 'Sim / não' },
  { value: 'photo', label: 'Fotografia' },
];

const cardLayoutOptions = [
  { value: 'classic', label: 'Clássico' },
  { value: 'compact', label: 'Compacto' },
  { value: 'centered', label: 'Centralizado' },
] as const;

const standardCardFields = [
  { key: 'full_name', label: 'Nome completo' },
  { key: 'student_number', label: 'Número estudantil' },
  { key: 'class', label: 'Turma atual' },
  { key: 'academic_year', label: 'Ano letivo' },
  { key: 'admission_date', label: 'Data de admissão' },
  { key: 'birth_date', label: 'Data de nascimento' },
  { key: 'email', label: 'E-mail do aluno' },
  { key: 'guardian_name', label: 'Nome do responsável' },
  { key: 'guardian_phone', label: 'Telefone do responsável' },
  { key: 'address', label: 'Morada' },
];
const requiredCardFieldKeys = ['full_name', 'student_number'];

function getStringOptions(value: Json): string[] {
  return Array.isArray(value) ? value.filter((option): option is string => typeof option === 'string') : [];
}

function createFieldKey(label: string) {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 34);
  return `f_${slug}`;
}

export default function SchoolSettingsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const schoolId = profile?.school_id ?? null;
  const styles = useThemedStyles(baseStyles);
  const [school, setSchool] = useState<School | null>(null);
  const [fields, setFields] = useState<StudentField[]>([]);
  const [logoAsset, setLogoAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [primaryColor, setPrimaryColor] = useState('#1d4ed8');
  const [secondaryColor, setSecondaryColor] = useState('#eff6ff');
  const [cardLayout, setCardLayout] = useState<School['card_layout']>('classic');
  const [cardFields, setCardFields] = useState<string[]>(['full_name', 'student_number', 'class', 'academic_year']);
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<FieldType>('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [fieldRequired, setFieldRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingBranding, setSavingBranding] = useState(false);
  const [savingField, setSavingField] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const activeFields = useMemo(() => fields.filter((field) => field.active), [fields]);

  useEffect(() => {
    if (!schoolId || profile?.role !== 'admin') return;
    const currentSchoolId = schoolId;
    let active = true;
    async function loadSettings() {
      const [schoolResult, fieldsResult] = await Promise.all([
        getSupabase().from('schools')
          .select('id, name, cnpj, address, phone, logo_url, plan, active, lifecycle_status, min_grade, min_attendance, grade_edit_days, created_at, card_primary_color, card_secondary_color, card_layout, card_fields')
          .eq('id', currentSchoolId)
          .single(),
        getSupabase().from('school_student_fields')
          .select('id, school_id, label, field_key, field_type, is_required, options, active, sort_order, created_at')
          .eq('school_id', currentSchoolId)
          .order('sort_order')
          .order('created_at'),
      ]);
      if (schoolResult.error) throw schoolResult.error;
      if (fieldsResult.error) throw fieldsResult.error;
      if (!active) return;
      setSchool(schoolResult.data);
      setLogoPreview(schoolResult.data.logo_url);
      setPrimaryColor(schoolResult.data.card_primary_color);
      setSecondaryColor(schoolResult.data.card_secondary_color);
      setCardLayout(schoolResult.data.card_layout);
      const availableCardFields = new Set([
        ...standardCardFields.map((field) => field.key),
        ...(fieldsResult.data ?? [])
          .filter((field) => field.active)
          .map((field) => `custom:${field.field_key}`),
      ]);
      const selectedFields = schoolResult.data.card_fields.filter((field) => availableCardFields.has(field));
      setCardFields([...new Set([...requiredCardFieldKeys, ...selectedFields])]);
      setFields(fieldsResult.data ?? []);
      setError(null);
    }

    void loadSettings()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar as definições da escola.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [profile?.role, schoolId, refreshKey]);

  async function chooseLogo() {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });
      if (result.canceled) return;
      setLogoAsset(result.assets[0]);
      setLogoPreview(result.assets[0].uri);
    } catch (pickerError: unknown) {
      setError(pickerError instanceof Error ? pickerError.message : 'Não foi possível abrir as fotografias.');
    }
  }

  async function saveBranding() {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Esta conta não está associada a uma escola.');
      return;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor) || !/^#[0-9a-fA-F]{6}$/.test(secondaryColor)) {
      setError('Informe as cores em formato hexadecimal, por exemplo #1d4ed8.');
      return;
    }

    setSavingBranding(true);
    try {
      let logoUrl = school?.logo_url ?? null;
      if (logoAsset) {
        const path = await uploadSchoolImage(logoAsset, 'gestescola-school-logos', `${schoolId}/logos`);
        logoUrl = getSupabase().storage.from('gestescola-school-logos').getPublicUrl(path).data.publicUrl;
      }

      const { error: updateError } = await getSupabase().from('schools').update({
        logo_url: logoUrl,
        card_primary_color: primaryColor,
        card_secondary_color: secondaryColor,
        card_layout: cardLayout,
        card_fields: cardFields,
      }).eq('id', schoolId);
      if (updateError) throw updateError;

      setLogoAsset(null);
      setNotice('Identidade da escola e cartão estudantil atualizados.');
      setRefreshKey((key) => key + 1);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Falha ao guardar as definições da escola.');
    } finally {
      setSavingBranding(false);
    }
  }

  async function removeLogo() {
    if (!schoolId || !school?.logo_url) return;
    setError(null);
    setNotice(null);
    setSavingBranding(true);
    try {
      const { error: updateError } = await getSupabase().from('schools')
        .update({ logo_url: null })
        .eq('id', schoolId);
      if (updateError) throw updateError;
      setLogoAsset(null);
      setLogoPreview(null);
      setSchool((current) => current ? { ...current, logo_url: null } : current);
      setNotice('Logótipo removido da identidade da escola.');
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'Falha ao remover o logótipo.');
    } finally {
      setSavingBranding(false);
    }
  }

  async function addField() {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Esta conta não está associada a uma escola.');
      return;
    }
    const label = fieldLabel.trim();
    const baseFieldKey = createFieldKey(label);
    if (label.length < 2 || baseFieldKey === 'f_') {
      setError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    if (fields.some((field) => field.active && field.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setError('Já existe um campo ativo com este nome.');
      return;
    }
    const usedKeys = new Set(fields.map((field) => field.field_key));
    let fieldKey = baseFieldKey;
    let suffix = 2;
    while (usedKeys.has(fieldKey)) {
      const suffixText = String(suffix);
      fieldKey = `${baseFieldKey.slice(0, 39 - suffixText.length)}_${suffixText}`;
      suffix += 1;
    }
    const options = fieldType === 'select'
      ? [...new Set(fieldOptions.split(',').map((option) => option.trim()).filter(Boolean))]
      : [];
    if (fieldType === 'select' && (options.length === 0 || options.length > 30)) {
      setError('Informe entre 1 e 30 opções, separadas por vírgulas.');
      return;
    }

    setSavingField(true);
    try {
      const { error: insertError } = await getSupabase().from('school_student_fields').insert({
        school_id: schoolId,
        label,
        field_key: fieldKey,
        field_type: fieldType,
        is_required: fieldRequired,
        options,
        sort_order: fields.length,
      });
      if (insertError) throw insertError;
      setFieldLabel('');
      setFieldOptions('');
      setFieldRequired(false);
      setNotice(`Campo "${label}" adicionado ao formulário de matrícula.`);
      setRefreshKey((key) => key + 1);
    } catch (insertError: unknown) {
      setError(insertError instanceof Error ? insertError.message : 'Falha ao adicionar o campo personalizado.');
    } finally {
      setSavingField(false);
    }
  }

  async function deactivateField(field: StudentField) {
    setError(null);
    setNotice(null);
    if (!schoolId) {
      setError('Esta conta não está associada a uma escola.');
      return;
    }
    const { error: updateError } = await getSupabase().from('school_student_fields')
      .update({ active: false })
      .eq('id', field.id)
      .eq('school_id', schoolId);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setFields((current) => current.map((item) => item.id === field.id ? { ...item, active: false } : item));
    setCardFields((current) => current.filter((key) => key !== `custom:${field.field_key}`));
    setNotice(`O campo "${field.label}" foi desativado. Os valores já registados foram preservados.`);
  }

  function toggleCardField(key: string) {
    if (requiredCardFieldKeys.includes(key)) return;
    setCardFields((current) => current.includes(key)
      ? current.filter((field) => field !== key)
      : [...current, key]);
  }

  return (
    <Can role={['admin']} currentRole={profile?.role}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Definições da escola</Text>
          <Text style={styles.subtitle}>
            Configure a identidade escolar, o cartão estudantil e os campos adicionais do formulário de matrícula.
          </Text>
        </View>

        {error && <InlineMessage>{error}</InlineMessage>}
        {notice && <InlineMessage variant="success">{notice}</InlineMessage>}
        {loading && <Text style={styles.muted}>A carregar definições…</Text>}
        {!schoolId && <InlineMessage>Esta conta não está associada a uma escola.</InlineMessage>}

        {school && (
          <>
            <View style={styles.form}>
              <Text style={styles.sectionTitle}>Identidade escolar</Text>
              <Text style={styles.muted}>{school.name} · o logótipo aparece no cartão estudantil.</Text>
              {logoPreview ? (
                <Image source={{ uri: logoPreview }} resizeMode="contain" style={styles.logoPreview} />
              ) : (
                <View style={styles.logoPlaceholder}>
                  <Text style={styles.muted}>Nenhum logótipo carregado</Text>
                </View>
              )}
              <PrimaryButton label={logoAsset ? 'Escolher outro logótipo' : 'Carregar logótipo'} onPress={() => { void chooseLogo(); }} />
              {school.logo_url && (
                <TouchableOpacity accessibilityRole="button" onPress={() => { void removeLogo(); }}>
                  <Text style={styles.dangerText}>Remover logótipo</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.form}>
              <Text style={styles.sectionTitle}>Cartão estudantil</Text>
              <TextField label="Cor principal (HEX)" value={primaryColor} onChangeText={setPrimaryColor} placeholder="#1d4ed8" />
              <TextField label="Cor secundária (HEX)" value={secondaryColor} onChangeText={setSecondaryColor} placeholder="#eff6ff" />
              <ChoiceChips
                label="Disposição"
                value={cardLayout}
                options={cardLayoutOptions}
                onChange={setCardLayout}
              />
              <Text style={styles.fieldHeading}>Dados do aluno no cartão</Text>
              {standardCardFields.map((field) => (
                <TouchableOpacity
                  key={field.key}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: requiredCardFieldKeys.includes(field.key) || cardFields.includes(field.key) }}
                  onPress={() => toggleCardField(field.key)}
                  style={styles.checkRow}
                >
                  <Text style={styles.checkMark}>
                    {requiredCardFieldKeys.includes(field.key) || cardFields.includes(field.key) ? '✓' : '○'}
                  </Text>
                  <Text style={styles.optionText}>
                    {field.label}{requiredCardFieldKeys.includes(field.key) ? ' · obrigatório' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
              {activeFields.map((field) => {
                const key = `custom:${field.field_key}`;
                return (
                  <TouchableOpacity
                    key={field.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: cardFields.includes(key) }}
                    onPress={() => toggleCardField(key)}
                    style={styles.checkRow}
                  >
                    <Text style={styles.checkMark}>{cardFields.includes(key) ? '✓' : '○'}</Text>
                    <Text style={styles.optionText}>{field.label}{field.field_type === 'photo' ? ' (fotografia)' : ''}</Text>
                  </TouchableOpacity>
                );
              })}
              <Text style={styles.muted}>
                Nome e número estudantil são obrigatórios. O nome da escola, endereço, telefone e logótipo são incluídos automaticamente quando disponíveis.
              </Text>
              <PrimaryButton label="Guardar cartão e identidade" loading={savingBranding} onPress={() => { void saveBranding(); }} />
            </View>

            <View style={styles.form}>
              <Text style={styles.sectionTitle}>Campos do formulário de matrícula</Text>
              <Text style={styles.muted}>Os campos novos aparecem na matrícula. Desativar um campo não apaga os dados já guardados.</Text>
              <TextField label="Nome do campo" value={fieldLabel} onChangeText={setFieldLabel} placeholder="Ex.: Número de identificação" />
              <ChoiceChips label="Tipo de resposta" value={fieldType} options={fieldTypeOptions} onChange={setFieldType} />
              {fieldType === 'select' && (
                <TextField
                  label="Opções separadas por vírgula"
                  value={fieldOptions}
                  onChangeText={setFieldOptions}
                  placeholder="Ex.: Interno, Externo, Bolsista"
                />
              )}
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityState={{ checked: fieldRequired }}
                onPress={() => setFieldRequired((current) => !current)}
                style={styles.checkRow}
              >
                <Text style={styles.checkMark}>{fieldRequired ? '✓' : '○'}</Text>
                <Text style={styles.optionText}>Resposta obrigatória</Text>
              </TouchableOpacity>
              <PrimaryButton label="Adicionar campo" loading={savingField} onPress={() => { void addField(); }} />

              {activeFields.length === 0 ? (
                <Text style={styles.muted}>Ainda não há campos personalizados.</Text>
              ) : activeFields.map((field) => (
                <View key={field.id} style={styles.fieldRow}>
                  <View style={styles.fieldCopy}>
                    <Text style={styles.fieldName}>{field.label}{field.is_required ? ' · obrigatório' : ''}</Text>
                    <Text style={styles.muted}>
                      {fieldTypeOptions.find((option) => option.value === field.field_type)?.label}
                      {field.field_type === 'select' ? ` · ${getStringOptions(field.options).join(', ')}` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" onPress={() => { void deactivateField(field); }}>
                    <Text style={styles.dangerText}>Desativar</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </>
        )}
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
  fieldHeading: { color: '#334155', fontWeight: '700', marginTop: 4 },
  logoPreview: { width: '100%', height: 150, borderRadius: 10, backgroundColor: '#f8fafc' },
  logoPlaceholder: { minHeight: 100, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: '#cbd5e1', borderRadius: 10 },
  checkRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8 },
  checkMark: { color: '#2563eb', fontSize: 20, fontWeight: '700', width: 24 },
  optionText: { color: '#334155', fontSize: 14 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 12 },
  fieldCopy: { flex: 1, gap: 3 },
  fieldName: { color: '#0f172a', fontWeight: '700' },
  dangerText: { color: '#b91c1c', fontWeight: '700' },
  muted: { color: '#64748b', fontSize: 14, lineHeight: 20 },
});
