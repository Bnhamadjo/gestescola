import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { colorPalettes, type AppColors } from '@/theme/colors';

export type ThemeMode = 'system' | 'light' | 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  scheme: 'light' | 'dark';
  colors: AppColors;
  persistenceError: string | null;
  setMode: (mode: ThemeMode) => Promise<void>;
};

const STORAGE_KEY = 'gestescola.theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [persistenceError, setPersistenceError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((savedMode) => {
        if (active && isThemeMode(savedMode)) setModeState(savedMode);
      })
      .catch((error: unknown) => {
        if (active) {
          setPersistenceError(error instanceof Error
            ? `Não foi possível carregar a preferência de tema: ${error.message}`
            : 'Não foi possível carregar a preferência de tema.');
        }
      });

    return () => { active = false; };
  }, []);

  const setMode = useCallback(async (nextMode: ThemeMode) => {
    setModeState(nextMode);
    setPersistenceError(null);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, nextMode);
    } catch (error: unknown) {
      setPersistenceError(error instanceof Error
        ? `O tema mudou, mas não foi possível guardar a preferência: ${error.message}`
        : 'O tema mudou, mas não foi possível guardar a preferência.');
    }
  }, []);

  const scheme = mode === 'system' ? systemScheme ?? 'light' : mode;
  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    scheme,
    colors: colorPalettes[scheme],
    persistenceError,
    setMode,
  }), [mode, persistenceError, scheme, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useAppTheme deve ser usado dentro de ThemeProvider.');
  return theme;
}
