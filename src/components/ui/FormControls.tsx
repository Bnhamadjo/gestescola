import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  secureTextEntry?: boolean;
};

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  secureTextEntry = false,
}: TextFieldProps) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        keyboardType={keyboardType}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        textAlignVertical={multiline ? 'top' : 'center'}
        placeholderTextColor={colors.muted}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}

type ChoiceChipsProps<T extends string> = {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
};

export function ChoiceChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceChipsProps<T>) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choices}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[styles.choice, selected && styles.choiceSelected]}
            >
              <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: PrimaryButtonProps) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={[styles.primaryButton, (disabled || loading) && styles.buttonDisabled]}
    >
      {loading ? (
        <ActivityIndicator color={colors.primaryText} />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function InlineMessage({
  children,
  variant = 'error',
}: {
  children: ReactNode;
  variant?: 'error' | 'success' | 'info';
}) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const messageColor = variant === 'error'
    ? { backgroundColor: colors.dangerSoft, color: colors.danger }
    : variant === 'success'
      ? { backgroundColor: colors.successSoft, color: colors.success }
      : { backgroundColor: colors.primarySoft, color: colors.primaryStrong };
  return (
    <View style={[styles.message, { backgroundColor: messageColor.backgroundColor }]}>
      <Text style={[styles.messageText, { color: messageColor.color }]}>{children}</Text>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    field: { gap: 7 },
    label: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
    input: {
      minHeight: 46,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
      color: colors.text,
    },
    multiline: { minHeight: 110, paddingTop: 12 },
    choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    choice: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 13,
      borderRadius: 20,
      backgroundColor: colors.surfaceMuted,
    },
    choiceSelected: { backgroundColor: colors.primary },
    choiceText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
    choiceTextSelected: { color: colors.primaryText },
    primaryButton: {
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 10,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
    },
    buttonDisabled: { opacity: 0.6 },
    primaryButtonText: { color: colors.primaryText, fontSize: 15, fontWeight: '700' },
    message: { borderRadius: 10, padding: 12 },
    messageText: { fontSize: 14, lineHeight: 20 },
  });
}
