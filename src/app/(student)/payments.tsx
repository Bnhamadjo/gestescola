import { StyleSheet, Text, View } from 'react-native';
import { Can } from '@/components/ui/Can';
import { PaymentHistory } from '@/components/payments/PaymentHistory';
import { useAuthStore } from '@/store/authStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

export default function StudentPaymentsScreen() {
  const profile = useAuthStore((state) => state.profile);
  const styles = useThemedStyles(baseStyles);

  return (
    <Can role={['student']} currentRole={profile?.role}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>Meus pagamentos</Text>
          <Text style={styles.subtitle}>Consulte os pagamentos registados e guarde os recibos em PDF.</Text>
        </View>
        <PaymentHistory
          studentIds={profile?.id ? [profile.id] : []}
          studentNames={profile ? { [profile.id]: profile.full_name } : {}}
        />
      </View>
    </Can>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  header: { paddingHorizontal: 18, paddingTop: 18, gap: 5 },
  title: { color: '#0f172a', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#64748b', lineHeight: 20 },
});
