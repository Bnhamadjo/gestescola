import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { InlineMessage, PrimaryButton } from '@/components/ui/FormControls';
import { useAppTheme } from '@/theme/ThemeProvider';

export function UpdatePrompt() {
  const { colors } = useAppTheme();
  const {
    checkError,
    downloadError,
    isChecking,
    isDownloading,
    isUpdatePending,
  } = Updates.useUpdates();
  const [downloadedUpdate, setDownloadedUpdate] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checking = useRef(false);
  const enabled = !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled;

  const checkForUpdate = useCallback(async () => {
    if (
      !enabled
      || checking.current
      || isChecking
      || isDownloading
      || isUpdatePending
    ) return;

    checking.current = true;
    setDismissed(false);
    setError(null);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) return;

      const fetchedUpdate = await Updates.fetchUpdateAsync();
      if (fetchedUpdate.isNew) setDownloadedUpdate(true);
    } catch (updateError: unknown) {
      setError(updateError instanceof Error
        ? updateError.message
        : 'Não foi possível verificar ou descarregar a atualização.');
    } finally {
      checking.current = false;
    }
  }, [enabled, isChecking, isDownloading, isUpdatePending]);

  useEffect(() => {
    if (!enabled) return undefined;

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkForUpdate();
    });

    return () => subscription.remove();
  }, [checkForUpdate, enabled]);

  const updateReady = isUpdatePending || downloadedUpdate;
  const updateError = error ?? (!updateReady ? checkError?.message ?? downloadError?.message : undefined);
  const visible = enabled && !dismissed && (updateReady || Boolean(updateError));
  const styles = createStyles(colors);

  async function restartWithUpdate() {
    setRestarting(true);
    setError(null);
    try {
      await Updates.reloadAsync();
    } catch (reloadError: unknown) {
      setError(reloadError instanceof Error
        ? reloadError.message
        : 'Não foi possível reiniciar o aplicativo com a atualização.');
      setRestarting(false);
    }
  }

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={() => setDismissed(true)}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>
            {updateReady ? 'Atualização pronta' : 'Atualização indisponível'}
          </Text>
          <Text style={styles.description}>
            {updateReady
              ? 'Uma nova versão do gestEscola foi descarregada. Reinicie o aplicativo para aplicá-la agora.'
              : 'Não foi possível verificar a atualização. Verifique a ligação à internet e tente novamente.'}
          </Text>
          {updateError ? <InlineMessage>{updateError}</InlineMessage> : null}
          {updateReady ? (
            <PrimaryButton
              label="Atualizar agora"
              loading={restarting}
              onPress={() => { void restartWithUpdate(); }}
            />
          ) : (
            <PrimaryButton
              label="Tentar novamente"
              loading={isChecking || isDownloading}
              onPress={() => { void checkForUpdate(); }}
            />
          )}
          <Pressable
            accessibilityRole="button"
            disabled={restarting}
            onPress={() => setDismissed(true)}
            style={styles.laterButton}
          >
            <Text style={styles.laterText}>Mais tarde</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'center',
      padding: 20,
      backgroundColor: 'rgba(0, 0, 0, 0.48)',
    },
    card: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: 440,
      gap: 16,
      padding: 24,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '700',
    },
    description: {
      color: colors.textSecondary,
      fontSize: 15,
      lineHeight: 22,
    },
    laterButton: {
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    laterText: {
      color: colors.primaryStrong,
      fontSize: 15,
      fontWeight: '600',
    },
  });
}
