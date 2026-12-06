export function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR').format(new Date(`${value}T00:00:00`));
}
export function formatScore(value: number) {
  return value.toFixed(2).replace('.', ',');
}

export function formatGradeLevel(value: string | number) {
  const gradeLevel = String(value).trim();
  return /^\d+$/.test(gradeLevel) ? `${gradeLevel}.º ano` : gradeLevel;
}

export function formatFCFA(value: number) {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('O valor em FCFA deve ser um inteiro seguro.');
  }
  const grouped = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
    .format(value)
    .replace(/[\u00a0\u202f]/g, ' ');
  return `${grouped} FCFA`;
}
