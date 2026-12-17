# Acesso Duo Social Media — consulta transversal e mapa somente leitura

## Situação atual conferida

- A conta `souduosocial@gmail.com` existe (criada em 31/08/2026, último acesso hoje) e será mantida. Nenhum login novo, convite ou troca de senha.
- Vínculo na organização: perfil `leitura`, ativo, ligado à Assessoria de Marketing/Comunicação. O nome de exibição hoje é o próprio e-mail.
- Única permissão explícita: acesso à Agenda Fenasoja. Por isso o portal mostra só a Agenda.
- Faltam: o registro de perfil, o cadastro de pessoa da equipe (onde ficam nome e foto) e o vínculo de integrante em Marketing. Sem esse vínculo, o módulo de Marketing também não abre hoje.
- O sistema já separa, no servidor, ver o mapa (`map.view`) de vender, contratar e analisar (`map.manage_sales`, `map.manage_contracts`). A Dashboard Comercial exige permissão de vendas no servidor e uma permissão própria na tela. Nenhuma das duas será concedida.
- A abertura dos módulos de comissão é decidida por permissão do módulo, vínculo com a frente ou perfil elevado. Não existe hoje um perfil de consulta transversal.
- Concessões de permissão não geram registro de auditoria hoje.

## O que será feito

### 1. Identidade da conta (mesmo ID de usuário)
- Criar o registro de perfil com o nome Duo Social Media.
- Trocar o nome de exibição do membro de e-mail para Duo Social Media.
- Criar o cadastro de pessoa da equipe ligado à conta e incluí-la como integrante (não liderança) da Assessoria de Marketing/Comunicação, sem duplicar a equipe.
- Não alterar eventos antigos, responsáveis ou participantes de reuniões.

### 2. Foto do perfil
- Recortar a moldura escura externa da segunda imagem, enquadrar os dois rostos com folga para o recorte circular, aplicar ajuste leve de nitidez e contraste e manter preto e branco. Processamento por recorte e filtros, sem geração por IA, para não alterar feições.
- Gerar avatar quadrado leve (WebP) e gravá-lo no armazenamento privado de fotos da equipe, pelo mesmo registro usado por Equipe, Agenda e Marketing.

### 3. Perfil de consulta transversal
- Nova permissão explícita `commissions_read_access` ("consulta transversal"), atribuída só a esta conta pelo ID.
- Regra de abertura dos módulos: essa permissão abre comissões e assessorias em modo consulta, pelo portal e por link direto. Ela não equivale a vínculo com a frente, perfil elevado nem presidência.
- Continuam valendo as regras próprias de cada módulo: edição, aprovação, gestão de equipe, atas e anexos reservados seguem exigindo as permissões atuais. Financeiro Gerencial, área administrativa, Soja Store e os dados reservados da Gastronomia permanecem fora.
- No servidor: função de verificação da nova permissão e inclusão dela apenas nas leituras que hoje exigem permissão do módulo. Nenhuma regra de escrita será alterada.

### 4. Mapa Comercial somente leitura
- Conceder `map.view` à conta. Sem vendas, contratos, lotes, camadas, geometria ou análise.
- Conferir o que o servidor entrega a esse perfil (lotes, preços publicados, situação e nome do comprador pela leitura limitada já existente) e confirmar que pedidos, parcelas, contratos, expositores, negociações e reservas não retornam.
- Se alguma leitura do mapa trouxer campo restrito para esse perfil, limitar na origem, não na tela.

### 5. Dashboard Comercial bloqueada
- Sem botão ou card para a conta, sem abertura por `?painel=dashboard` e com recusa do servidor nas consultas de análise e de pedidos.
- Garantir que a consulta transversal não ative o painel de presidência.

### 6. Auditoria e revogação
- Registrar concessões e remoções de permissão no histórico de auditoria (quem, quando, qual), incluindo esta.
- Revogar = remover as duas permissões (`commissions_read_access` e `map.view`). O vínculo com Marketing, o nome e a foto permanecem.

### 7. Validação antes de publicar
- Testes automáticos das regras: consulta transversal abre módulos sem liberar edição; `map.view` não libera Dashboard nem Modo Vendas; perfis existentes mantêm o resultado anterior.
- Consultas no servidor simulando a identidade da conta: o que retorna no mapa, recusa da Dashboard e das operações de venda, e o efeito de revogar (dentro de transação desfeita, sem dados de teste).
- Conferência dos demais perfis (admin, presidências, voluntários) por comparação das regras antes e depois.
- Verificação na tela em desktop e celular depende de uma sessão da Duo. Sem ela, essa parte será informada como pendente. Nenhuma credencial será pedida por mensagem.
- Nada será publicado sem pedido explícito. A parte de servidor vale imediatamente, pois o banco é único; a parte de tela só aparece no site após a publicação.

## Pontos para sua confirmação
- Gastronomia e Financeiro Gerencial ficam com as restrições próprias atuais (a conta não entra neles). Se quiser incluí-los em consulta, avise.
- Preços dos espaços aparecem no mapa para quem tem leitura. A Duo os verá como qualquer leitor do mapa.

## Detalhes técnicos
- Dados (por ID `6de0e064…`): `profiles` (novo), `org_members.nome_exibicao`, `commission_people` (novo, `user_id`), `commission_responsibles` (integrante de Marketing, `person_id`), `user_capabilities` (+`commissions_read_access`, +`map.view`), `audit_log`.
- Avatar: Pillow no sandbox; bucket privado `team-avatars`; `commission_people.avatar_path` gravado pela rotina existente de confirmação de foto, com `legacy_photo=false`.
- Migração: função `SECURITY DEFINER` para a nova permissão (execução só para `authenticated`), gatilho de auditoria em `user_capabilities`, e ajuste pontual das funções de leitura por módulo levantadas no início (`map_can_access_segment` e correlatas), sem tocar em `has_capability` nem em políticas de escrita.
- Cliente: `resolveModuleAccess` (`src/hooks/useModuleAccess.ts`) e `CommissionPortalPage` passam a reconhecer a consulta transversal para módulos não sensíveis; `resolveMapPermissions` e `CommercialMapPage` não mudam de regra, só ganham testes.
- Primeiro passo da execução: ler `team_avatar_prepare/commit`, `team_save_volunteer`, o que o vínculo de integrante concede e todas as funções que checam permissão de módulo, antes de qualquer gravação.
- Registrar a regra em `AGENTS.md` e na memória do projeto.
