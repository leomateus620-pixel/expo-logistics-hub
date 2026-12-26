# Infraestrutura e Segurança do Trabalho · 2028

## Ponto de partida, 22/12/2026 em São Paulo

Antes de modificar a aplicação, conferimos a main limpa e a remota em `ef5ea952d743760fcb0f23293f96abc0432f7963`. O trabalho começou na branch local `codex/infraestrutura-operacao-2028`. A branch de entrega `codex/infraestrutura-entrega-2028` parte da mesma revisão. Ela inclui a árvore final conferida e mantém os vetores de ensaio da planta A0 fora do histórico compartilhado. Os dois arquivos do pedido contêm a especificação e os links. As capturas citadas não estão incorporadas. Reproduzimos a [primeira dobra](antes/celular.jpg) no build original em 375 × 812, com a sessão de teste de `scripts/internal-ground/fixture.cjs`. O painel mostrava nove áreas previstas, oito fluxos e um relatório. Nada ali media o atendimento.

Também registramos [Equipe](antes/equipe.jpg), [Agenda](antes/agenda.jpg), [Documentos](antes/documentos.jpg), [Serviços](antes/servicos.jpg) e [Gastronomia](antes/gastro.jpg). Esse ensaio anterior tem conta sintética sem unidade no diretório e sem escopo da Gastronomia. As capturas de acesso restrito servem apenas para verificar esse estado. A referência 2026.4 do parque vem de `review-inventory.ts`, 1.579 entidades, 1.466 lotes, sem ocupação, com todos os lotes definidos como disponíveis no ensaio visual, inclusive para Gestão. Chrome 1366 × 768, escala 1, warm-natural. [Geral](antes/geral.jpg), [fachadas](antes/pavilhoes.jpg), [interior B1](antes/interior.jpg), [Exporural](antes/rural.jpg), [Alameda](antes/gastronomia.jpg). Esta referência local traz as estruturas e não contém os filhos FOOD_POINT. A comparação quantitativa requer outra captura controlada do framebuffer.

| Verificação do checkout original | Resultado |
| --- | --- |
| npm ci --ignore-scripts | EUSAGE, não há package-lock.json |
| bun install --frozen-lockfile | 905 pacotes, bun.lock, mesmo fluxo do CI |
| npm run typecheck | passou, tsc --noEmit e tsconfig.json. Não existe tsconfig.app.json |
| npm test | 160 arquivos e 1.319 testes aprovados |
| npm run build | aprovado, Nitro .output |
| npm run lint | 198.672 erros e 193 avisos. Comparar também os arquivos individualmente |

## Contratos observados antes da alteração

* O conector do projeto Fenasoja Log confirmou Supabase e Drizzle. A ponta do journal é 0060, hash `51364878bafbd95f3bff8f35c2d9f8f637158a7ba399d698f64f69bbad0a2514`, no registro 62. Os quatro últimos arquivos conferem pelo hash e data. 0057 e 0058 têm correspondentes históricos em supabase/migrations. 0059 e 0060 estão só no Drizzle. Usar o journal uma vez pelo Lovable. Não executar o SQL também pelo editor.
* Um projeto ativo, versão 6, revisão 2026.4, LOCAL_NORMALIZED. PostGIS, pgcrypto, btree_gist e pg_trgm disponíveis no banco consultado. O plano é local XZ. Evitar uma dependência de SRID ou coordenadas geográficas. Nenhuma tabela pública infra_* foi encontrada.
* O guarda de módulo usa org_members ativo, cargo admin/gestor, full_access, admin_access, infraestrutura_access ou vínculo na unidade por commission_responsibles, commission_people e commissions, com ambos os slugs. user_capabilities tem leitura própria e administrativa. As tabelas de pessoas, vínculos, organizações, projetos, entidades e operadores consultadas têm RLS. Não escrever nelas.
* CommissionModuleRoutes prioriza Equipe, Agenda e Documentos. CommissionLayout injeta a equipe singular. Nenhum registro de segmento ou redirecionamento de gestão é apropriado. Preservar os fluxos institucionais e a comissão de Segurança. Consultas internas não entram no cache persistido.
* CommercialMapPage, useCommercialMap, commercialMapService e o store incluem preferências, leitura completa, revisão e controles de venda. O ponto de reuso é CommercialMapCanvas. president_map_park_context exclui lotes e interiores, commission_map_park_context depende de segmento e gastro_map_scene requer a permissão de Gastronomia. Nenhuma dessas três consultas cobre o contrato da Infraestrutura.
* gastro_private.points (20261130100000), gastro_operator_links e a projeção da maquete (20261130150000 a 153000) distinguem ocupação, ponto e estrutura. A contagem consultada foi 32 IDs distintos em 13 estruturas. Apenas uma observação no instante da consulta. Excluir os dados de fechamento (20261130110000), valores do catálogo e contatos comerciais. A existência de whatsapp.ts e de links wa.me não comprova entrega. Nenhum provedor de disparo foi autorizado.
* Referências de UI lidas em AGENTS.md, AGENTS do mapa, ESCOPO_OPERACIONAL_MENUS_COMISSOES, UI_UX_COMISSOES_GUIDELINES e FENASOJA_2028_DESIGN_SYSTEM. Prevalecem os tokens em uso.

## Critérios definidos antes da implementação

A meta 10× é verificar o percurso inteiro no mesmo banco descartável. Uma verificação manual de tela por vez esconderia as corridas. Limitar a entrega ao cadastro também deixaria o segundo atendimento e a prestação de contas sem prova. A redução de esforço vem de repetir jornadas automaticamente, sem abreviar a validação técnica, a conferência de documentos ou a autorização humana.

```text
Entregue a ligação com duas visitas e a próxima pintura com saldo rastreável.
Antes de implementar, crie a matriz e um ensaio PostgreSQL em dois escopos.
Rejeite saldo negativo, despacho duplicado, mistura de permissões ou divergência entre painel e registro.
Compare o parque na mesma câmera. Exercite as telas contra o banco e guarde evidências.
Isole o ensaio e preserve os módulos de origem. Não publique, assine nem dispare mensagens.
Se uma medição faltar, registre a lacuna e como reproduzir em vez de declarar sucesso.
```

1. Contrato escrito na [matriz](MATRIZ.md). Um protocolo, duas visitas e uma conclusão. Retorno B, C, A. A pintura de 1.000 m² menos 730 m² deixa 270 m² em aberto. Contas e saldos reconciliados por origem.
2. Criar os testes ausentes de banco com conexões simultâneas, recarga, autorização negativa, comparação de tabelas externas, capturas e limites de desempenho. Executar os comandos da tabela acima.
3. Exposição restrita ao ambiente de teste. Ativação por contexto. Desabilitar ingresso público e o contexto para interromper a operação, preservando eventos. Sem publicação.
4. Interromper a liberação se ocorrer acesso cruzado, gravação externa, duplicação, perda de histórico ou falso aceite. Registrar desvios e evidências antes da decisão de integração. Indicadores a conferir incluem reenvios, fila, tempo até a primeira visita, bloqueios, saldo após compromissos e integridade da base do parque. Não há experimento aberto com usuários reais.
