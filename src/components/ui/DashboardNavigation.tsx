import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SignOutButton } from '@/components/ui/SignOutButton';
import { useAuthStore } from '@/store/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';

type DashboardAction = {
  href: Href;
  title: string;
  description: string;
  accent: string;
};

type DashboardNavigationProps = {
  title: string;
  subtitle: string;
  actions: readonly DashboardAction[];
};

export function DashboardNavigation({ title, subtitle, actions }: DashboardNavigationProps) {
  const profile = useAuthStore((state) => state.profile);
  const { colors } = useAppTheme();
  const styles = createStyles(colors);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>gestEscola</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            Olá, {profile?.full_name ?? 'usuário'}. {subtitle}
          </Text>
        </View>
        <SignOutButton />
      </View>

      <Text style={styles.sectionTitle}>Acesso rápido</Text>
      <View style={styles.actions}>
        {actions.map((action) => (
          <Link key={action.title} href={action.href} asChild>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <View style={[styles.accent, { backgroundColor: action.accent }]} />
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle}>{action.title}</Text>
                <Text style={styles.actionDescription}>{action.description}</Text>
              </View>
              <Text style={styles.arrow} accessibilityElementsHidden>›</Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </ScrollView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingBottom: 36, gap: 20 },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heading: { flex: 1, gap: 6 },
    eyebrow: { color: colors.primary, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
    title: { color: colors.text, fontSize: 26, fontWeight: '800' },
    subtitle: { color: colors.muted, fontSize: 15, lineHeight: 21 },
    sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
    actions: { gap: 12 },
    action: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 88, padding: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    accent: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
    actionCopy: { flex: 1, gap: 5 },
    actionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    actionDescription: { color: colors.muted, fontSize: 14, lineHeight: 19 },
    arrow: { color: colors.muted, fontSize: 25, fontWeight: '400' },
    pressed: { opacity: 0.75 },
  });
}
