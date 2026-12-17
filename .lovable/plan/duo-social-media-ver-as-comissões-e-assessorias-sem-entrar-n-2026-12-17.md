# Duo Social Media: ver as comissões e assessorias sem entrar nelas

## Objetivo

A conta Duo Social Media passa a enxergar, no portal, os cartões de todas as comissões e assessorias, mas só consegue entrar em Marketing e Comunicação, onde é integrante. Agenda Fenasoja e Mapa Comercial (somente visualização) ficam como estão. A Dashboard Comercial continua fechada.

## Como fica para a Duo

| Área | Comportamento |
| --- | --- |
| Agenda Fenasoja | Sem mudança |
| Mapa Comercial | Sem mudança: somente visualização |
| Marketing e Comunicação | Abre normalmente, pelo vínculo de integrante |
| Demais comissões e assessorias | O cartão aparece no portal com nome e responsáveis, marcado como "Somente visualização", com cadeado e sem botão de abrir |
| Endereço direto de um módulo bloqueado | Mostra a tela de "sem acesso", igual a qualquer perfil não autorizado |
| Financeiro, Gastronomia e área administrativa | Continuam fechados; os cartões de Financeiro e Gastronomia que já fazem parte da lista de comissões aparecem bloqueados como os demais |

## Passos

1. Conferir no servidor o que a conta lê hoje dentro dos módulos das outras comissões (o perfil de leitura da organização já existia antes da concessão especial). Se houver leitura além do que o cartão mostra, relatar antes de mexer em regras de banco, porque elas valem para todos os perfis de leitura.
2. Mudar o significado da permissão de consulta transversal: de "abre os módulos" para "lista os módulos". Ela deixa de liberar a entrada e passa a servir só para exibir os cartões.
3. No portal, incluir na lista as comissões e assessorias que a conta pode ver mas não abrir, usando o estado bloqueado que o cartão já possui, com o texto "Somente visualização".
4. Garantir que o cartão bloqueado não leve a lugar nenhum: sem link para o módulo, sem atalho para o mapa do setor e sem destino de presidência.
5. Manter a entrada em Marketing pelo vínculo de integrante, sem depender da permissão especial.
6. Atualizar os testes da regra: com a permissão, o módulo aparece mas não abre; Marketing abre pelo vínculo; área administrativa, Financeiro e Gastronomia seguem fechados; outros perfis não mudam.
7. Atualizar a regra registrada do projeto e a memória da conta Duo com o novo comportamento.
8. Validar na tela, em desktop e celular, até onde for possível sem a sessão da Duo, e informar o que ficou pendente de teste com a conta.

## O que não muda

- Nenhum dado, vínculo, nome ou foto da conta é alterado.
- Nenhuma permissão é adicionada ou removida no banco: a conta mantém as mesmas três concessões; muda apenas o que a de consulta transversal representa.
- Admin, presidências, voluntários e demais perfis mantêm os acessos atuais.
- Nada é publicado sem pedido.

## Detalhes técnicos

- `src/hooks/useModuleAccess.ts`: `resolveModuleAccess` deixa de somar `hasCrossReadAccess` em `canAccess` e passa a devolver também `canList` (acesso real ou `commissions_read_access` em módulo não administrativo). `ModuleAccessGuard` segue usando só `canAccess`, então rotas diretas ficam bloqueadas.
- `src/pages/commissions/CommissionPortalPage.tsx`: `filteredGroups` mantém itens com estado `allowed` ou com `canList`; para estes, `resolveCommissionAccess` devolve `deniedAccess` com rótulo "Somente visualização". `shownModuleSlugs`, `sectorMaps` e `chairs` continuam considerando apenas `allowed`.
- `src/components/commissions/CommissionCard.tsx`: já renderiza o estado `denied` com cadeado; ajustar apenas o rótulo quando vier do modo de listagem.
- `src/hooks/useModuleAccess.crossRead.test.ts`: reescrever as expectativas para o novo contrato.
- `AGENTS.md` (regra de `commissions_read_access`) e `mem://auth/duo-social-media-access.md`: trocar "abre e consulta" por "lista sem entrar; entra só em Marketing".
- A permissão não é referenciada por nenhuma função ou política do banco (conferido), portanto não há migração prevista.
