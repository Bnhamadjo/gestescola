import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/store/authStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { ThemeProvider, useAppTheme } from '@/theme/ThemeProvider';

const HOME: Record<string, string> = {
  admin: '/(admin)/dashboard',
  secretary: '/(admin)/dashboard',
  finance: '/(admin)/dashboard',
  teacher: '/(teacher)/dashboard',
  student: '/(student)/dashboard',
  parent: '/(parent)/dashboard',
  super_admin: '/(admin)/dashboard',
};

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

function AppContent() {
  const { colors, scheme } = useAppTheme();

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {isSupabaseConfigured
        ? <AuthenticatedApp />
        : <SupabaseSetupScreen colors={colors} />}
    </>
  );
}

function SupabaseSetupScreen({ colors }: { colors: ReturnType<typeof useAppTheme>['colors'] }) {
  return (
    <View style={[styles.setupContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.setupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.primaryStrong }]}>Configure o Supabase</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          O app está executando, mas faltam as credenciais do projeto. Copie
          .env.example para .env e informe a URL do projeto e a chave anon
          (publicável) do Supabase.
        </Text>
        <Text style={[styles.code, { backgroundColor: colors.surfaceMuted, color: colors.text }]}>
          EXPO_PUBLIC_GESTESCOLA_SUPABASE_URL{'\n'}
          EXPO_PUBLIC_GESTESCOLA_SUPABASE_ANON_KEY
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          Depois, reinicie o Expo com npm run start:clear. Não use a chave
          service_role no app e não compartilhe credenciais em mensagens.
        </Text>
      </View>
    </View>
  );
}

function AuthenticatedApp() {
  const { colors } = useAppTheme();
  useAuth();
  const { session, profile, loading } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';

    if (!session && !inAuth) router.replace('/(auth)/login');
    else if (session && profile && inAuth) {
      router.replace(HOME[profile.role]);
    }
  }, [session, profile, loading, segments, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}

const styles = StyleSheet.create({
  setupContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  setupCard: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    gap: 16,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
  },
  title: { fontSize: 24, fontWeight: '700' },
  description: { fontSize: 16, lineHeight: 24 },
  code: {
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
  },
});