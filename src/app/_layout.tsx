import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { InlineMessage, PrimaryButton } from '@/components/ui/FormControls';
import { useAuth } from '@/hooks/useAuth';
import { getSchoolLifecycleLabel } from '@/lib/schoolLifecycle';
import type { SchoolLifecycleStatus } from '@/lib/schoolLifecycle';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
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
          O app está executando, mas faltam as credenciais do projeto. Defina
          a URL do Supabase e a chave publicável no ambiente EAS da compilação
          ou no arquivo .env.local para desenvolvimento local.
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

  if (
    session
    && profile
    && !profile.active
  ) {
    return <SchoolAccessBlockedScreen status="unavailable" accountInactive />;
  }

  if (
    session
    && profile
    && profile.role !== 'super_admin'
    && profile.school_lifecycle_status !== 'active'
  ) {
    return <SchoolAccessBlockedScreen status={profile.school_lifecycle_status ?? 'unavailable'} />;
  }

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}

function SchoolAccessBlockedScreen({
  status,
  accountInactive = false,
}: {
  status: SchoolLifecycleStatus | 'unavailable';
  accountInactive?: boolean;
}) {
  const { colors } = useAppTheme();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    setError(null);
    try {
      const { error: signOutError } = await getSupabase().auth.signOut();
      if (signOutError) throw signOutError;
    } catch (signOutError: unknown) {
      setError(signOutError instanceof Error ? signOutError.message : 'Não foi possível terminar a sessão.');
      setSigningOut(false);
    }
  }

  const unavailable = status === 'unavailable' && !accountInactive;
  return (
    <View style={[styles.setupContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.setupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.primaryStrong }]}>
          {accountInactive
            ? 'Conta desativada'
            : unavailable
              ? 'Acesso temporariamente indisponível'
              : 'Instituição sem acesso ativo'}
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {accountInactive
            ? 'Esta conta foi desativada por um administrador. Contacte o administrador da escola ou o superadmin para reativá-la.'
            : unavailable
              ? 'Não foi possível confirmar o estado da instituição. Por segurança, o acesso aos dados está bloqueado. Tente novamente mais tarde ou contacte o suporte.'
              : `A instituição está ${getSchoolLifecycleLabel(status).toLowerCase()}. Os dados foram preservados, mas as contas da instituição não podem aceder ao sistema até que o superadmin a reative.`}
        </Text>
        {error && <InlineMessage>{error}</InlineMessage>}
        <PrimaryButton label="Terminar sessão" loading={signingOut} onPress={() => { void signOut(); }} />
      </View>
    </View>
  );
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