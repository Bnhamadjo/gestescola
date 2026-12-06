import { useMemo } from 'react';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AppColors } from '@/theme/colors';

type StyleMap = Record<string, Record<string, unknown>>;
type ColorProperty = 'backgroundColor' | 'borderColor' | 'borderTopColor' | 'borderBottomColor' | 'color';

const backgroundColorKeys: Record<string, keyof AppColors> = {
  '#f8fafc': 'background',
  '#eff6ff': 'primarySoft',
  '#fff': 'surface',
  '#ffffff': 'surface',
  '#f1f5f9': 'surfaceMuted',
  '#e2e8f0': 'surfaceMuted',
  '#dbeafe': 'primarySoft',
  '#fee2e2': 'dangerSoft',
  '#fef2f2': 'dangerSoft',
  '#dcfce7': 'successSoft',
  '#f0fdf4': 'successSoft',
  '#fef3c7': 'warningSoft',
};

const textColorKeys: Record<string, keyof AppColors> = {
  '#0f172a': 'text',
  '#1e293b': 'text',
  '#334155': 'textSecondary',
  '#475569': 'muted',
  '#64748b': 'muted',
  '#2563eb': 'primary',
  '#1d4ed8': 'primaryStrong',
  '#1e40af': 'primaryStrong',
  '#15803d': 'success',
  '#16a34a': 'success',
  '#166534': 'success',
  '#b45309': 'warning',
  '#92400e': 'warning',
  '#b91c1c': 'danger',
  '#dc2626': 'danger',
  '#991b1b': 'danger',
  '#7f1d1d': 'danger',
  '#fff': 'primaryText',
  '#ffffff': 'primaryText',
};

function mapColor(
  property: ColorProperty,
  value: unknown,
  colors: AppColors,
): unknown {
  if (typeof value !== 'string') return value;
  const key = value.toLowerCase();
  if (property === 'color') {
    const colorKey = textColorKeys[key];
    return colorKey ? colors[colorKey] : value;
  }
  if (property === 'backgroundColor') {
    if (key === '#2563eb') return colors.primary;
    if (key === '#1d4ed8') return colors.primaryStrong;
    if (key === '#fecaca') return colors.dangerBorder;
    const colorKey = backgroundColorKeys[key];
    return colorKey ? colors[colorKey] : value;
  }
  if (property === 'borderColor' || property === 'borderTopColor' || property === 'borderBottomColor') {
    if (key === '#fecaca') return colors.dangerBorder;
    if (key === '#e2e8f0' || key === '#cbd5e1') return colors.border;
  }
  return value;
}

export function useThemedStyles<T extends StyleMap>(baseStyles: T): T {
  const { colors } = useAppTheme();
  return useMemo(() => {
    const themed = {} as T;
    const colorProperties: ColorProperty[] = [
      'backgroundColor',
      'borderColor',
      'borderTopColor',
      'borderBottomColor',
      'color',
    ];

    for (const [name, style] of Object.entries(baseStyles)) {
      const nextStyle = { ...style };
      for (const property of colorProperties) {
        if (property in nextStyle) {
          nextStyle[property] = mapColor(property, nextStyle[property], colors);
        }
      }
      themed[name as keyof T] = nextStyle as T[keyof T];
    }

    return themed;
  }, [baseStyles, colors]);
}
