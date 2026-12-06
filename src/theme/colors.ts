export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  muted: string;
  border: string;
  primary: string;
  primaryStrong: string;
  primarySoft: string;
  primaryText: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
};

export const colorPalettes: Record<'light' | 'dark', AppColors> = {
  light: {
    background: '#f8fafc',
    surface: '#ffffff',
    surfaceMuted: '#f1f5f9',
    text: '#0f172a',
    textSecondary: '#334155',
    muted: '#64748b',
    border: '#e2e8f0',
    primary: '#2563eb',
    primaryStrong: '#1d4ed8',
    primarySoft: '#eff6ff',
    primaryText: '#ffffff',
    success: '#166534',
    successSoft: '#f0fdf4',
    warning: '#92400e',
    warningSoft: '#fffbeb',
    danger: '#b91c1c',
    dangerSoft: '#fef2f2',
    dangerBorder: '#fecaca',
  },
  dark: {
    background: '#0b1220',
    surface: '#111b2e',
    surfaceMuted: '#182b47',
    text: '#f1f5f9',
    textSecondary: '#cbd5e1',
    muted: '#a7b3c5',
    border: '#26364f',
    primary: '#60a5fa',
    primaryStrong: '#93c5fd',
    primarySoft: '#182b47',
    primaryText: '#0b1220',
    success: '#4ade80',
    successSoft: '#143324',
    warning: '#fbbf24',
    warningSoft: '#3a2a12',
    danger: '#f87171',
    dangerSoft: '#351b24',
    dangerBorder: '#69303a',
  },
};
