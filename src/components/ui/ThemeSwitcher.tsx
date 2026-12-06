import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme, type ThemeMode } from '@/theme/ThemeProvider';

const nextModes: Record<ThemeMode, ThemeMode> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const modeLabels: Record<ThemeMode, string> = {
  system: 'Sistema',
  light: 'Claro',
  dark: 'Escuro',
};

export function ThemeSwitcher() {
  const { mode, colors, persistenceError, setMode } = useAppTheme();

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tema ${modeLabels[mode]}. Toque para alternar.`}
        onPress={() => { void setMode(nextModes[mode]); }}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primarySoft, borderColor: colors.border },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.label, { color: colors.primaryStrong }]}>Tema: {modeLabels[mode]}</Text>
      </Pressable>
      {persistenceError && (
        <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>
          {persistenceError}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'flex-end' },
  button: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderRadius: 10 },
  label: { fontSize: 12, fontWeight: '700' },
  error: { maxWidth: 220, marginTop: 4, fontSize: 11 },
  pressed: { opacity: 0.75 },
});
