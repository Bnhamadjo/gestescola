import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { HOME_ROUTE_BY_ROLE } from '@/lib/appRoutes';
import { useAuthStore } from '@/store/authStore';

export default function NotFoundScreen() {
  const session = useAuthStore((state) => state.session);
  const profile = useAuthStore((state) => state.profile);
  const loading = useAuthStore((state) => state.loading);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <Redirect
      href={session && profile ? HOME_ROUTE_BY_ROLE[profile.role] : '/(auth)/login'}
    />
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
