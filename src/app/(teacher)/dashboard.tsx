import { DashboardNavigation } from '@/components/ui/DashboardNavigation';

const actions = [
  { href: '/(teacher)/grades', title: 'Notas', description: 'Registre avaliações e acompanhe o histórico por turma.', accent: '#7c3aed' },
  { href: '/(teacher)/attendance', title: 'Frequência', description: 'Marque presença, falta, atraso ou justificativa.', accent: '#0891b2' },
  { href: '/(teacher)/announcements', title: 'Comunicados', description: 'Publique e consulte avisos da comunidade escolar.', accent: '#16a34a' },
] as const;

export default function TeacherDashboard() {
  return (
    <DashboardNavigation
      title="Painel do professor"
      subtitle="Acesse suas atividades acadêmicas."
      actions={actions}
    />
  );
}
