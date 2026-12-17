# AGENTS.md

Regras de frontend do Mapa Comercial: `src/features/commercial-map/AGENTS.md`. Regras da Equipe Fenasoja (bots): `src/features/workers/AGENTS.md`.

- Em novos controles de expansão e revisões visuais, use ícone de função, rótulo e indicador de aberto/fechado com foco visível. Oculte o marcador nativo do controle para evitar a duplicação do indicador.

- Commercial sale recovery shares attempt verification across map and checkout; dismiss only local notices after explicit confirmation and a fresh successful no-order lookup, and keep retry payloads in owner-scoped memory until resolution — why: avoid permanent warnings without cancelling orders or silently changing an uncertain submission's idempotency scope.

- Mudanças de planta em segmentos do mapa comercial (ex.: Exporural 2028) arquivam lotes antigos (nunca apagam), registram origem em `map_lot_lineage` e snapshot em `map_reference_migration_snapshots` — por quê: rastreabilidade e rollback sem perder vendas/contratos.
- Lotes novos criados por reparcelamento nascem `BLOCKED` até precificação aprovada (Exporural 2028 já liberada pelo usuário em 26/09/2026) — por quê: não liberar checkout sem preço oficial.
- Identificação comercial exibida deve resolver número/quadra/segmento/pavilhão a partir de lotes e entidades persistidos, mantendo códigos técnicos e snapshots históricos distintos — por quê: renumeração não pode ser inferida de IDs nem reescrever vendas anteriores.
- Revisões internas do Pavilhão 13 preservam os IDs técnicos B5-M001–103 e criam apenas B5-M104; número exibido, posição e área vêm da revisão oficial vigente — por quê: reorganizar a planta sem romper histórico ou vínculos comerciais.
- Identidade visual opcional de venda fica vinculada ao pedido confirmado em bucket privado; mapas só recebem URLs temporárias após autorização por projeto ou link de escopo — por quê: evitar vazamento e aplicar a mesma imagem a todos os itens sem replicar arquivos.
- Espaços comerciais sem número podem manter `lot_number` nulo e uma faixa de preço explícita independente do número — por quê: a área de 568,78 m² da Expo Rural deve ser vendável sem inventar identidade ou mudar os preços das demais parcelas.
- Fluxo comercial em quatro fases: vendas (checkout e registro individual) criam Venda em aberto (`SALE_OPEN`, amarelo, `lot_sales.status=OPEN`, item `PENDING_SIGNATURE`); só `confirm_sale_order_items` (permissão map.manage_sales, idempotente) marca Vendido azul; `cancel_sale_order_items` devolve a Disponível sem apagar histórico; os 57 itens históricos ficam `LEGACY_UNVERIFIED` e continuam SOLD — por quê: anexar contrato não comprova assinatura e venda aberta nunca é receita realizada.
<!-- LOVABLE:BEGIN -->
- Prévia pública: imagem por área e metadados de escopo somente após validar o token; nunca incluir comprador nem token na imagem — por quê: proteger links revogados e dados comerciais.
<!-- LOVABLE:END -->
- Acesso de comissão a segmento do mapa (`map_can_access_segment`) depende só de segmento ativo + capability; completude é estrutural (lotes com geometria), sem contagens fixas de baseline, e a view `commercial_lot_pricing_2028` é security_invoker — por quê: reparcelamentos não podem derrubar portais nem expor preços de outros segmentos.
- Contratos que abrangem uma venda inteira ficam em `lot_contracts` com `scope='ORDER_ITEMS'` + `order_id` e espaços explícitos em `lot_contract_lots` (um arquivo, várias ligações); contratos por lote seguem `scope='LOT'`. Listagem/detalhe/anexação de vendas na Dashboard passam por RPCs que revalidam `map.manage_sales`/`map.manage_contracts` — por quê: abrangência auditável sem duplicar arquivos nem ampliar RLS.
- Revisão de venda passa só por `revise_sale_order_items`: busca limitada ao pavilhão/segmento persistido, retirada cancela sem apagar, adição herda o estado, parcelas pagas não mudam e todas as revisões entram no histórico — por quê: evitar lotes homônimos e divergências entre mapa, pedido e parcelas.
- Leitura completa do Mapa Comercial usa só `map.view` (entrada pela comissão redireciona a /mapa-comercial); nome/situação do comprador vêm de `commercial_map_lot_buyers`, sem documento, contato ou pagamento — por quê: consulta não pode depender de permissão de venda nem expor dados pessoais.

- Listagem transversal das comissões e assessorias é a capability `commissions_read_access` (constante em `src/hooks/useModuleAccess.ts`): só faz o cartão da frente aparecer bloqueado no portal (`canList`), nunca libera a entrada (`canAccess`), rota direta, área administrativa ou escrita; entrar continua exigindo vínculo ou permissão da própria frente; concessões e remoções em `user_capabilities` são registradas em `audit_log` por gatilho — por quê: ver que uma frente existe não é poder abri-la, e o acesso especial precisa ser auditável e revogável sem perfil elevado.

- Políticas RLS do Mapa Comercial e da Agenda usam conjuntos calculados uma vez por consulta (funções SECURITY DEFINER como `map_viewable_project_ids`, `map_segment_lot_ids`, `cronograma_visible_event_ids`), nunca funções por linha nem EXISTS em tabelas que também têm RLS — por quê: as checagens encadeadas estouravam o tempo do banco e derrubavam mapa e Agenda; rollback em `docs/performance/rollback_rls_set_based_2026-10-07.sql`.
- Toda política SELECT baseada em conjunto calculado (ex.: `cronograma_visible_event_ids`) em tabela que recebe `INSERT ... RETURNING` precisa também de uma condição sobre a própria linha (ex.: `created_by_user_id = auth.uid()`) — por quê: o conjunto é calculado antes da inserção e não enxerga a linha nova, o que bloqueava a criação de eventos.
- Meeting exports return authenticated file bytes with the matching Content-Type and attachment filename, not JSON storage links; keep the deployed exporter aligned with its client — why: the download client rejects JSON even when the request succeeds.

## Cursor Cloud specific instructions

- `bun install` (lock oficial: `bun.lock`). `bun run dev` em 127.0.0.1:8080. Verificar com `npm run typecheck`, `npm run build`, `npm test` (lint tem dívida histórica no README).
- Sem sessão: portal em `/`; login do mapa em `/login/mapa-comercial`; variáveis públicas no `.env` versionado.

- Routing runs on TanStack Start file routes (`src/routes/`); screens keep importing navigation from `@/lib/app-router` (react-router-compatible surface with descendant `<Routes>`), never from `@tanstack/react-router` or `router-compat` directly — why: one place keeps relative targets, merged params, plain query strings and `#` fragments behaving as before.
- The server renders only the document head; the interface mounts in the browser inside `ClientOnly` in `src/routes/__root.tsx`. Link previews (title, description, image, canonical) are declared in the `head()` of each route file, with public-map values kept beside the feature (`parkShareMetadata.ts`) — why: messaging apps read the first HTML and never run the app.
- Query strings stay plain through `src/lib/search-serialization.ts` in every router (app and tests) — why: the router default JSON-encodes values and would break existing links and `searchParams.get`.
- Tests wrap screens with `MemoryRouter`/`BrowserRouter` from `@/lib/app-router-testing`; the former `src/test/` suite is kept in `.lovable/migrate-to-tanstack/test-backups/` until re-wired — why: it predates strict typing and the new entry points.
- React 19: pass `inert` as a boolean (`inert: true`), never an empty string — why: an empty string is read as false and leaves hidden panels interactive.
