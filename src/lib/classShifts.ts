export const CLASS_SHIFT_VALUES = ['morning', 'afternoon', 'evening'] as const;

export type ClassShift = typeof CLASS_SHIFT_VALUES[number];

export const CLASS_SHIFT_OPTIONS: readonly { value: ClassShift; label: string }[] = [
  { value: 'morning', label: 'Manhã' },
  { value: 'afternoon', label: 'Tarde' },
  { value: 'evening', label: 'Noite' },
];

export function formatClassShift(value: string) {
  return CLASS_SHIFT_OPTIONS.find((option) => option.value === value)?.label ?? value;
}
