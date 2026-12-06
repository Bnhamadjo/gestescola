import { DashboardNavigation } from '@/components/ui/DashboardNavigation';

const actions = [
  { href: '/(parent)/children', title: 'Meus filhos', description: 'Veja os alunos vinculados e suas turmas atuais.', accent: '#2563eb' },
  { href: '/(parent)/payments', title: 'Recibos', description: 'Consulte pagamentos dos seus filhos e guarde recibos PDF.', accent: '#0f766e' },
] as const;

export default function ParentDashboard() {
  return (
    <DashboardNavigation
      title="Painel do responsável"
      subtitle="Acompanhe as informações escolares dos alunos vinculados."
      actions={actions}
    />
  );
}
