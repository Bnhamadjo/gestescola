import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getSupabase } from '@/lib/supabase';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';

export function SignOutButton() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    const { error: signOutError } = await getSupabase().auth.signOut();
    setError(signOutError?.message ?? null);
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
        onPress={() => { void signOut(); }}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Sair</Text>
      </Pressable>
      {error && <Text accessibilityRole="alert" style={styles.error}>Não foi possível sair: {error}</Text>}
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    container: { alignItems: 'flex-end' },
    button: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
    },
    buttonText: { color: colors.textSecondary, fontWeight: '700' },
    error: { maxWidth: 180, marginTop: 6, color: colors.danger, lineHeight: 18, textAlign: 'right' },
    pressed: { opacity: 0.75 },
  });
}
