import { DashboardNavigation } from '@/components/ui/DashboardNavigation';

const actions = [
  { href: '/(teacher)/classes', title: 'As minhas turmas', description: 'Consulte os alunos das turmas em que é professor titular.', accent: '#2563eb' },
  { href: '/(teacher)/grades', title: 'Notas', description: 'Registre avaliações e acompanhe o histórico por turma.', accent: '#7c3aed' },
  { href: '/(teacher)/attendance', title: 'Frequência', description: 'Marque presença, falta, atraso ou justificativa.', accent: '#0891b2' },
  { href: '/(teacher)/reports', title: 'Acompanhamento pedagógico', description: 'Analise notas e frequência por aluno, turma, disciplina ou nível e exporte relatórios.', accent: '#0f766e' },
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
