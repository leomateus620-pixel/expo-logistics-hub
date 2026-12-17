# Duo Social Media: voltar ao acesso original e incluir atalho do mapa público

## Resultado para a conta souduosocial@gmail.com

- Agenda Fenasoja: continua igual.
- Marketing e Comunicação: abre normalmente (a conta segue como integrante de apoio).
- Demais comissões e assessorias: deixam de aparecer no portal e não abrem por endereço direto.
- Mapa Comercial interno e Dashboard Comercial: sem acesso, na tela e no servidor.
- Novo cartão "Mapa da Fenasoja" no portal, com ícone próprio, que abre o mapa público oficial em https://mapafenasoja.com/parque-completo em nova aba.
- Conta, nome de exibição e foto permanecem como estão.

## O que será desfeito

1. Retirar da conta as duas permissões concedidas hoje: a listagem de todas as comissões e a leitura do Mapa Comercial. A retirada fica registrada na auditoria.
2. Remover do portal a regra de "Somente visualização" criada para essa listagem (cartões bloqueados), o rótulo correspondente e o teste dessa regra.
3. Remover a regra correspondente das notas técnicas do projeto.

## O que será mantido

- O login existente, o perfil "Duo Social Media", a foto e o vínculo com Marketing.
- O registro de auditoria de concessões e remoções de permissões (vale para todas as contas e não libera nada).
- A correção do aviso de erro 403 das rotinas da Equipe Fenasoja, que é geral e não é uma liberação.

## Atalho do mapa público

- Uma permissão de atalho, ligada ao ID da conta, que só faz o cartão aparecer no portal. Ela não libera nenhum dado: o mapa público já é aberto a qualquer visitante.
- O cartão não aparece para as outras contas, e o portal delas não muda.
- O endereço e o domínio do mapa público e o QR Code da revista não são tocados.

## Verificação

- Testes: a conta entra só em Agenda e Marketing; nenhuma outra frente é listada; o cartão do mapa público aparece só com a permissão de atalho e aponta para o domínio oficial.
- Servidor: conferir, simulando a sessão da conta, que lotes, preços e compradores do Mapa Comercial voltam vazios e que a Agenda e Marketing continuam respondendo.
- Tela: conferir o portal na pré-visualização, em computador e celular, se houver sessão da Duo disponível; caso contrário, essa conferência fica pendente.
- Nada será publicado sem pedido.

## Detalhes técnicos

- Dados: `DELETE` em `user_capabilities` de `commissions_read_access` e `map.view` para o usuário `6de0e064…`; `INSERT` de `public_map_shortcut`. `cronograma_eventos_access`, `profiles`, `org_members`, `commission_people` e `commission_responsibles` ficam intactos.
- Código: reverter `canList`/`CROSS_COMMISSION_READ_CAPABILITY` em `src/hooks/useModuleAccess.ts`, `viewOnly` em `portalTypes.ts` e `CommissionCard.tsx`, e o trecho de listagem em `CommissionPortalPage.tsx`; apagar `useModuleAccess.crossRead.test.ts`.
- Novo destino no portal (`portalRegistry.ts`) usando `PUBLIC_PARK_URL` de `publicMapHost.ts`, exibido em `CommissionPortalPage.tsx` quando `hasCapability('public_map_shortcut')`; link externo com `target="_blank" rel="noopener noreferrer"`. Teste pequeno para a regra de exibição.
- `AGENTS.md`: remover a regra de `commissions_read_access` e registrar a do atalho (capability só de apresentação, sem efeito no servidor).
- Migração `0055_user_capabilities_audit` permanece; nenhuma migração nova.
