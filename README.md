# gestEscola

gestEscola é um SaaS multi-tenant para gestão de colégios e escolas secundárias, com autenticação, notas, frequência, turmas, matrículas, comunicações e isolamento por escola.

## Stack

- React Native 0.88 + React 19
- Expo SDK 58 + Expo Router
- TypeScript strict
- Supabase Auth, Postgres, RLS, Storage e Edge Functions
- Zustand, TanStack Query, React Hook Form e Zod
- NativeWind/Tailwind CSS
- EAS Build e EAS Submit

## Configuração

1. Crie o projeto Supabase com o nome `gestescola`.
2. Copie `.env.example` para `.env.local` (`Copy-Item .env.example .env.local` no PowerShell) e substitua os valores de exemplo pela Project URL e pela chave `anon`/publishable do Supabase. Para builds e atualizações EAS, configure `EXPO_PUBLIC_GESTESCOLA_SUPABASE_URL` e `EXPO_PUBLIC_GESTESCOLA_SUPABASE_ANON_KEY` nos ambientes correspondentes. Nunca use `service_role` no aplicativo.
3. Reinicie o servidor Expo com `npm run start:clear` para carregar as variáveis. Sem credenciais válidas, o app mostra uma tela de configuração em vez de falhar.
4. Em um banco novo, execute as migrations em `supabase/migrations/` na ordem 0001 a 0027. Em um banco existente, verifique primeiro o esquema e o histórico: não reaplique as migrations iniciais às cegas, pois elas não são um processo automático de conversão de qualquer esquema legado. A migração `0013_gestescola_superadmin_school_access.sql` completa o acesso do superadmin às escolas; `0014_gestescola_independent_student_records.sql` cria fichas independentes de alunos, preserva os IDs académicos existentes e migra as matrículas para o novo registo; `0015_gestescola_break_guardian_rls_recursion.sql` elimina a recursão entre as políticas RLS de alunos e responsáveis; `0016_gestescola_class_shift_values.sql` padroniza os turnos como `morning`, `afternoon` e `evening`; `0017_gestescola_classes_created_at.sql` adiciona `created_at` a `classes`; `0018_gestescola_legacy_schema_compatibility.sql` completa colunas de compatibilidade e publica a função de data do servidor; `0019_gestescola_school_lifecycle.sql` permite ao superadmin hibernar, cancelar, suprimir/arquivar e reativar instituições, regista as transições e bloqueia o acesso por RLS sem apagar dados; `0020_gestescola_announcement_insert_policy.sql` restringe a publicação de avisos a administradores e professores da escola ativa e valida o autor e a turma; `0021_gestescola_guardian_link_rls.sql` alinha a leitura dos vínculos com o ID da ficha de aluno, inclusive quando o aluno ainda não tem conta; `0022_gestescola_school_branding_student_fields.sql` habilita logotipos escolares, cartões personalizados, campos de matrícula configuráveis, fotografias privadas de alunos e registos diários de acompanhamento; `0023_gestescola_expand_profile_roles.sql` permite os perfis secretaria e finanças na restrição do papel; `0024_gestescola_school_cashflow.sql` cria o registo de despesas, o resumo de entradas/saídas/saldo e o histórico de operações de secretaria e finanças; `0025_gestescola_homeroom_teacher_roster.sql` permite ao professor titular consultar a lista de alunos ativos matriculados nas suas turmas; `0026_gestescola_teacher_records_integrity.sql` valida os períodos e tipos de avaliação e define as permissões de lançamento de frequência; `0027_gestescola_academic_reports_access.sql` habilita a consulta dos relatórios pedagógicos pela secretaria e a leitura histórica de frequência do professor nas disciplinas atribuídas.
5. Implante as funções `gestescola-create-user` e `gestescola-update-user` depois de aplicar as migrations. A primeira cria contas sem convite; a segunda permite ao superadmin editar usuários de qualquer escola e ao administrador escolar editar somente perfis não administrativos da própria escola, incluindo redefinição de senha. Ambas validam o chamador no servidor e usam a chave `service_role` apenas na Edge Function. Reimplante as funções após alterações; elas respondem ao preflight CORS para clientes web.
6. A função antiga `gestescola-send-invite` só é necessária para integrações legadas que ainda enviem convites por e-mail; o app atual cria contas diretamente e não depende dela.
7. Crie o primeiro usuário superadmin no Supabase Auth e associe o perfil e as claims `role = super_admin` e `school_id = null`. Esse passo inicial é feito uma única vez pelo operador do projeto.
8. Entre como superadmin, abra **Gestão do sistema → Escolas**, cadastre cada escola e crie o acesso do respetivo administrador. Defina uma senha inicial forte e entregue-a por um canal seguro. Nenhum e-mail é enviado; o endereço fica marcado como confirmado sem verificação, então confira-o com o administrador antes de criar a conta. O superadmin também pode hibernar, cancelar, suprimir/arquivar e reativar uma instituição; qualquer estado não ativo bloqueia o acesso das contas associadas, mantém os dados e pode ser revertido.
9. As policies usam as claims protegidas do JWT, não consultam `profiles` para obter o papel. Após qualquer alteração manual de claims, termine a sessão e entre novamente.

## Comandos

```sh
npm install
npm run start:clear
npm run typecheck
npm run lint
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote
npx supabase functions deploy gestescola-create-user --project-ref YOUR_PROJECT_REF
npx supabase functions deploy gestescola-update-user --project-ref YOUR_PROJECT_REF
npm run build:android:development
npm run build:android:preview
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform android --profile production
```

### Atualizações OTA

O projeto usa EAS Update com runtime baseado em fingerprint, que só entrega uma atualização a builds compatíveis com o código nativo instalado. Os ambientes e canais `preview` e `production` estão alinhados nos perfis EAS. O perfil `preview` gera um APK instalável; `production` gera uma build para distribuição pela loja.

Instale uma nova build de preview uma vez para adotar o runtime fingerprint. Builds antigas com runtime `appVersion` não recebem atualizações publicadas para o novo runtime. Depois disso, para gerar o APK de teste ou publicar alterações compatíveis:

```sh
npm run build:android:preview
npx eas-cli@latest update --channel preview --environment preview --message "Descrição da atualização"
```

Para produção, use:

```sh
npm run build:android:production
npx eas-cli@latest update --channel production --environment production --message "Descrição da atualização"
```

O app verifica e descarrega atualizações OTA ao abrir e ao voltar ao primeiro plano. Quando uma atualização está pronta, mostra um aviso com a opção **Atualizar agora**; se for adiada, será aplicada na próxima abertura. Este aviso aparece dentro do app, não é uma notificação do sistema. JavaScript, estilos e imagens podem ser atualizados por OTA; alterações nativas, permissões, dependências nativas ou SDK exigem uma nova build e instalação. Não publique no canal `production` algo ainda não validado em `preview`.

### Recuperar o histórico de um banco existente

Se `npx supabase migration list --remote` mostrar o histórico remoto vazio, mas o banco já contiver as alterações das migrations antigas, faça primeiro um backup e compare o esquema, as funções e as políticas RLS com os arquivos em `supabase/migrations/`. **Não execute este reparo se não tiver confirmado que as migrations 0001 a 0022 já estão refletidas no banco.** Para este projeto existente, depois dessa confirmação, registre somente o histórico como aplicado e deixe as migrations 0023 a 0027 serem executadas normalmente:

```powershell
npx supabase migration repair --status applied --remote 0001 0002 0003 0004 0005 0006 0007 0008 0009 0010 0011 0012 0013 0014 0015 0016 0017 0018 0019 0020 0021 0022
npx supabase db push --remote
```

O reparo altera apenas o histórico de migrations; não cria nem corrige objetos SQL. O `db push` seguinte aplica as migrations 0023 a 0027. Se a comparação encontrar diferenças nas migrations anteriores, pare e faça uma migration de compatibilidade específica antes de reparar o histórico.

## Relatórios pedagógicos

O painel **Acompanhamento pedagógico** apresenta notas e frequência por aluno, turma, disciplina e nível, com filtros por ano letivo e período e exportação em PDF ou Excel. Professores veem apenas as suas atribuições; administração e secretaria veem a própria escola. Aplique também `0026_gestescola_teacher_records_integrity.sql` e `0027_gestescola_academic_reports_access.sql` para habilitar a leitura histórica da frequência dos professores e a consulta de notas/frequência pela secretaria.

## Regras de negócio

Se `public.audit_log` estiver ausente num banco legado, a migration `0024_gestescola_school_cashflow.sql` cria a tabela com a estrutura usada pelo histórico de auditoria antes de aplicar suas políticas e gatilhos.

- **RN-01:** isolamento obrigatório por `school_id` e RLS.
- **RN-02:** uma matrícula ativa por aluno/turma.
- **RN-03:** notas de 0 a 20, com duas casas decimais.
- **RN-04:** médias ponderadas calculadas pelas views SQL.
- **RN-05:** aprovado com média maior ou igual a `min_grade`; recuperação entre 8 e 9,99; abaixo de 8, reprovado.
- **RN-06:** frequência mínima de 75%; atraso conta como 0,5 falta; justificada não conta.
- **RN-07:** somente professor com `teaching_assignment` lança notas.
- **RN-08:** professor registra apenas no dia atual; administrador corrige retroativo.
- **RN-09:** responsável acessa somente filhos vinculados em `guardians`.
- **RN-10:** exclusão lógica por `active = false`.
- **RN-11:** onboarding controlado; superadmin cria administradores escolares, administrador da escola cria secretaria, finanças, professores, alunos e responsáveis, e a secretaria só cria alunos e responsáveis; as contas são criadas sem envio de convite e a senha inicial deve ser entregue por canal seguro.
- **RN-12:** notas ficam imutáveis após 30 dias, salvo edição administrativa com justificativa registrada.
- **RN-13:** pagamentos são registados manualmente em XOF (FCFA), sem gateway; recibos anulados permanecem no histórico de auditoria.
- **RN-14:** exportações respeitam escola e papel, e os valores monetários são apresentados em FCFA sem casas decimais.
- **RN-15:** secretaria gere cadastros de alunos/responsáveis, vínculos e matrículas e consulta/exporta relatórios pedagógicos; não altera notas ou frequência. Finanças gere pagamentos, recibos e exportação financeira, sem acesso a notas ou frequência.
- **RN-16:** a ficha escolar do aluno existe sem conta de login; um perfil autenticável pode ser vinculado opcionalmente. O número estudantil é gerado no cadastro, e notas, frequência, pagamentos e histórico ficam relacionados pelo ID da ficha.
- **RN-17:** a matrícula inicial cria aluno, matrícula e evento de histórico numa única operação. Cartão estudantil e ficha/histórico são PDFs gerados a partir da ficha selecionada; os PDFs devem ser guardados pelo utilizador após a exportação.
- **RN-18:** somente o superadmin altera o ciclo de vida da instituição. Hibernar, cancelar e suprimir/arquivar bloqueia o acesso de todas as contas da escola sem apagar dados; a reativação restaura o acesso e cada transição é auditada.
- **RN-19:** administradores escolares configuram a identidade visual dos cartões e os campos de matrícula; campos desativados deixam de aparecer em novos formulários, mas os valores já guardados são preservados.
- **RN-20:** administradores e secretaria podem adicionar registos datados de comportamento, assiduidade, observações positivas, pedagógicas ou outras à ficha do aluno; a frequência quantitativa continua no módulo próprio.
- **RN-21:** finanças e administradores registam entradas por pagamentos e saídas por despesas em XOF; anulações preservam os registos e o fluxo mensal apresenta apenas movimentos confirmados.
- **RN-22:** o administrador acompanha a atividade da secretaria e finanças; operações nos módulos escolares e financeiros registam o autor e a hora, e ações administrativas são atribuídas à própria conta do administrador.
- **RN-23:** o administrador atribui um professor titular por turma; esse professor consulta as fichas dos alunos com matrícula ativa na turma, enquanto o lançamento de notas e frequência continua sujeito às atribuições por disciplina.
- **RN-24:** o administrador atribui professores a turmas e disciplinas no painel de atribuições pedagógicas; apenas professores com a respetiva atribuição podem lançar notas e frequência.
- **RN-25:** professores consultam notas e frequência das turmas e disciplinas atribuídas; administração e secretaria consultam e exportam os dados da própria escola, filtrados por ano letivo, período, nível, turma, disciplina e aluno.

## Matriz RBAC

| Recurso | super_admin | admin | secretaria | finanças | teacher | student | parent |
|---|---|---|---|---|---|---|---|
| Escolas | Cria, atribui administradores e gere estados | Própria | Não gerencia | Não gerencia | Não gerencia | Não gerencia | Não gerencia |
| Perfis | Todos | Cria os perfis operacionais da escola | Cria alunos/responsáveis | Consulta apenas nomes de alunos para recibos | Própria escola, leitura | Próprio | Próprio |
| Fichas e histórico do aluno | Todas | Gere a escola | Cria fichas, matrículas e vínculos | Consulta apenas nomes para recibos | Consulta alunos das turmas atribuídas | Própria ficha vinculada | Fichas dos filhos vinculados |
| Turmas/matrículas/vínculos | Todas | Gerencia escola | Gere matrículas e vínculos familiares | Não | Consulta atribuídas | Próprio | Filhos |
| Notas/frequência | Todas | Todas da escola | Consulta da escola | Não | Atribuições | Próprias | Filhos |
| Pagamentos | Acesso global por RLS | Regista, anula e exporta na escola | Não | Regista, anula e exporta na escola | Não | Próprios recibos | Recibos dos filhos vinculados |
| Exportações | Sistema | Registos escolares e financeiro | Relatórios pedagógicos | Apenas financeiras | Relatórios das atribuições | Boletim próprio | Boletim dos filhos |

## Segurança e publicação

- Nunca inclua `SUPABASE_SERVICE_ROLE_KEY` no app Expo.
- Não compartilhe senhas iniciais em comunicados ou canais públicos; entregue-as por um canal seguro.
- Reimplante `gestescola-create-user` após alterações; a função responde ao preflight CORS para clientes web.
- `expo-notifications` exige development build ou build EAS.
- Execute migrations antes do primeiro login.
- Aplique as migrations antes de atualizar o app e reimplante `gestescola-create-user`; o bloqueio de sessão e RLS depende do estado atualizado no banco.
- Despesas só podem ser lançadas e anuladas por finanças ou administrador da escola; o histórico não deve ser apagado.
- Use HTTPS em produção e habilite secrets de Edge Functions no painel.

## Checklist final

- [ ] Projeto Supabase criado como `gestescola`
- [ ] Variáveis `EXPO_PUBLIC_GESTESCOLA_SUPABASE_URL` e `EXPO_PUBLIC_GESTESCOLA_SUPABASE_ANON_KEY` configuradas localmente e nos ambientes EAS usados
- [ ] RLS ativada em todas as tabelas
- [ ] Migrations 0001 a 0027 aplicadas antes de usar os novos cargos, fichas de alunos, vínculos familiares, turnos de turma, pagamentos, despesas, estados de instituição, personalização escolar, professor titular e relatórios pedagógicos
- [ ] Registos e recibos verificados com perfis de escola, aluno e responsável
- [ ] Policies revisadas com usuários de todos os perfis
- [ ] Buckets `gestescola-avatars` e `gestescola-documents` configurados
- [ ] Edge Functions implantadas
- [ ] Bundle/package `com.gestescola.app` configurados
- [ ] Deep link `gestescola://` testado
- [ ] Build de produção e notificação em development build testados

## Erros comuns a evitar

### Arquitetura
1. Não omitir `school_id` em tabelas de domínio.
2. Não confiar apenas no estado do app para autorização.
3. Não armazenar a chave `service_role` no cliente.
4. Não fazer exclusão física de registros acadêmicos.
5. Não calcular média ponderada no app.

### Expo e React Native
6. Não usar uma chave antiga de ambiente Supabase.
7. Não redirecionar enquanto `loading` ainda é verdadeiro.
8. Não usar Expo Go para APIs que exigem development build.
9. Não esquecer `expo-router/entry` como entrada.
10. Não esquecer `AsyncStorage` na persistência da sessão.
11. Não usar links absolutos sem configurar o scheme.

### Supabase
12. Não habilitar tabelas sem RLS.
13. Não criar policies com `1=1`.
14. Não esquecer índices de chaves multi-tenant.
15. Não permitir `attendance` de outra data no perfil professor.
16. Não usar seleções `*`; declare campos explícitos.
17. Não implantar Edge Functions sem validar o usuário chamador.
18. Não reutilizar a chave anon como service role.

### Negócio
19. Não aceitar notas fora de 0 a 20.
20. Não editar notas antigas sem justificativa.
21. Não permitir responsável sem vínculo em `guardians`.
22. Não permitir professor sem `teaching_assignment`.
23. Não contar justificada como falta.
24. Não considerar atraso como presença integral.

### Publicação
25. Não publicar antes de testar migrations em ambiente limpo.
26. Não deixar URLs ou secrets hardcoded.
27. Não enviar build sem bundle/package do gestEscola.
28. Não publicar Edge Functions sem secrets configurados.
