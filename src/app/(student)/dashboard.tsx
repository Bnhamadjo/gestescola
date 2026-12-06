import { DashboardNavigation } from '@/components/ui/DashboardNavigation';

const actions = [
  { href: '/(student)/grades', title: 'Minhas notas', description: 'Consulte avaliações, médias e situação por disciplina.', accent: '#7c3aed' },
  { href: '/(student)/attendance', title: 'Minha frequência', description: 'Acompanhe seu histórico de presença.', accent: '#0891b2' },
  { href: '/(student)/payments', title: 'Meus pagamentos', description: 'Consulte pagamentos registados e guarde recibos em PDF.', accent: '#0f766e' },
] as const;

export default function StudentDashboard() {
  return (
    <DashboardNavigation
      title="Painel do aluno"
      subtitle="Acompanhe seu desempenho e sua frequência."
      actions={actions}
    />
  );
}
