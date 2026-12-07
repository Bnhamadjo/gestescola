export const SCHOOL_LIFECYCLE_OPTIONS = [
  { value: 'active', label: 'Ativa' },
  { value: 'hibernated', label: 'Hibernada' },
  { value: 'cancelled', label: 'Cancelada' },
  { value: 'suppressed', label: 'Suprimida (arquivada)' },
] as const;

export type SchoolLifecycleStatus = typeof SCHOOL_LIFECYCLE_OPTIONS[number]['value'];

export function getSchoolLifecycleLabel(status: SchoolLifecycleStatus | 'unavailable') {
  if (status === 'unavailable') return 'Estado indisponível';
  return SCHOOL_LIFECYCLE_OPTIONS.find((option) => option.value === status)?.label ?? status;
}
