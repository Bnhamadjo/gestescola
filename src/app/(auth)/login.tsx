import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { z } from 'zod';
import { getSupabase } from '@/lib/supabase';
import { useThemedStyles } from '@/theme/useThemedStyles';

const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres'),
});
type LoginValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const styles = useThemedStyles(baseStyles);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function signIn(values: LoginValues) {
    setSubmitError(null);
    const { error } = await getSupabase().auth.signInWithPassword(values);
    if (error) setSubmitError(error.message);
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.brand}>gestEscola</Text>
        <Text style={styles.subtitle}>Gestão escolar segura</Text>
        <Controller control={control} name="email" render={({ field, fieldState }) => (
          <View style={styles.field}>
            <Text style={styles.label}>E-mail</Text>
            <TextInput autoCapitalize="none" keyboardType="email-address" style={styles.input} value={field.value} onChangeText={field.onChange} />
            {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
          </View>
        )} />
        <Controller control={control} name="password" render={({ field, fieldState }) => (
          <View style={styles.field}>
            <Text style={styles.label}>Senha</Text>
            <TextInput secureTextEntry style={styles.input} value={field.value} onChangeText={field.onChange} />
            {fieldState.error && <Text style={styles.error}>{fieldState.error.message}</Text>}
          </View>
        )} />
        {submitError && <Text style={styles.error}>{submitError}</Text>}
        <TouchableOpacity style={styles.button} disabled={isSubmitting} onPress={() => { void handleSubmit(signIn)(); }}>
          {isSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Fazer login</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 16, padding: 24, gap: 14 },
  brand: { color: '#1d4ed8', fontSize: 30, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#64748b', textAlign: 'center', marginBottom: 8 },
  field: { gap: 6 },
  label: { color: '#334155', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    color: '#0f172a',
  },
  error: { color: '#dc2626', fontSize: 13 },
  button: { height: 48, borderRadius: 10, backgroundColor: '#2563eb', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontWeight: '700' },
});
