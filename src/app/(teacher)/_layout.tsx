import { Stack } from 'expo-router';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function TeacherLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack screenOptions={{
      headerShown: true,
      title: 'gestEscola',
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.text,
      headerTitleStyle: { fontWeight: '700' },
      headerRight: () => <ThemeSwitcher />,
      contentStyle: { backgroundColor: colors.background },
    }} />
  );
}
