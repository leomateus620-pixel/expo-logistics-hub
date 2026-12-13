# Fenasoja AI · matriz anterior à implementação

Base de comparação `5fd67bc896` em 13/12/2026. O inventário de [33 unidades, aliases e módulos](UNIDADES.md) é gerado pelos registros da aplicação. Esta lista orienta a implementação. Os resultados dos ensaios ficam separados das hipóteses.

O conector de Fenasoja Log indicou Supabase ativo, última versão `20261207153000`, Drizzle 0047, 382 políticas públicas e a função de limite de sessão. O snapshot do editor ainda indicava `d137aa81`. Revalidar a sincronização antes de aplicar. O lock npm já registra Drizzle, postgres, React 18.3.1, Motion 14.3.0, Recharts 2.15.4 e Zod 3.25.76.

Cada operação revalida a sessão, o vínculo ativo na organização selecionada e a capacidade aplicável. Leituras com o JWT do usuário mantêm RLS e os controles das RPCs. Um identificador informado só seleciona dentro desse conjunto. Destinos e atualizações de cartões repetem a verificação. A coluna de teste indica um caso que deve bloquear o resultado. As letras identificam as famílias do inventário.

| Rota | Fonte de verdade | Regra do servidor | Campos permitidos | Ação | Confirmação | Cartão | Teste de recusa |
|---|---|---|---|---|---|---|---|
| /portal e áreas autenticadas | Auth, fenasoja_session_status, org_members | sessão válida, sem vínculo só orientação | primeiro nome validado e opções | receber, navegar | ativar captura | saudação | login, QR, sessão expirada |
| /cronograma-eventos | cronograma_eventos, vínculos de responsável e comissão, subeventos e acompanhantes | cronograma_eventos_access ou acesso pleno, RLS e vínculo pessoal | título, data, hora, situação, local, descrição, responsáveis | hoje, amanhã, próximos, criados, responsáveis, novidades, detalhe | livre | linha do tempo | evento de outro membro e planejamento restrito |
| U · /comissoes/{módulo}/agenda | commissions, commission_people, commission_responsibles, cronograma_unit_agenda e cronograma_unit_metrics | vínculo ativo na frente ou concessão do módulo, RLS, guarda específica quando existente | nome da unidade, métricas e agenda projetada | próximos, equipe, indicadores | livre | comissão e linha do tempo | unidade de outra organização ou homônima |
| /cronograma-eventos e U | diretório institucional e cronograma_save_event | cronograma_writer_org_ids ou cronograma_unit_can_manage da origem, relacionamentos e intervalos válidos | ficha revisada, efeitos, ID e versão | preparar, corrigir, descartar, criar um evento | proposta ativa e confirmação explícita | rascunho e comprovante | revogação, eco, replay alterado, ID preexistente |
| /eventos-restaurante-arena | venue_get_permissions, venue_spaces, venue_check_availability, venue_events | venue_events_access e visibilidade do evento | horários e ocupação, sem detalhes contratuais | disponibilidade, montagem e próxima reserva | livre | horários | reserva por voz, evento privado |
| M · /mapa-comercial e /comissoes/{segmento}/mapa-comercial | map_projects, map_segments, map_entities, commercial_lots, commercial_lot_pricing_2028 | mapa completo ou map_can_access_segment específico, RLS | identificação oficial, área, situação e preço individual autorizado | localizar e enquadrar | livre | lote ou ponto | outro segmento, reconstruir totais |
| M · painel presidencial | president_map_scopes, president_map_inventory e president_map_detail | slug, comissão, organização e projeto concedidos | fração, área, percentual, preço só individual | consultar setor | livre | progresso | valor agregado, outro setor |
| /mapa-comercial · Dashboard | inventário vigente, regras de preço, lot_sale_orders, itens e vendas | mapa integral, map.analytics.view e autorização da fonte comercial | pedidos distintos, lotes, área e centavos agregados | andamento e assinaturas | fala discreta | indicador | mapa sem análise, cessão no denominador |
| /comissoes/financeiro-gerencial | financial_editions e financial_edition_summary | financial_can(financial_access), roster e edição | previsto, confirmado, comprometido, pago, recebido, saldo | consultar | leitura privada por padrão | financeiro | admin fora do roster |
| L · /comissoes/logistica | transports, guests_safe | módulo, ciclo operacional e RLS | horários, situação e pendências sem contatos | deslocamentos e hóspedes | livre | operação | operador exclusivo da loja |
| S · /comissoes/soja-store | soja_store_access e inventário oficial | escopo ativo, stock.view | posições e quantidades | consultar estoque | livre | operação | logística sem vínculo na loja |
| G · /comissoes/gastronomia | gastro_context e projeções oficiais | contexto operacional e controle da fonte | situação e quantidades permitidas | consultar | livre | operação | ponto do mapa sem operação |
| /portal · história | kb_entries e kb_questions | acervo institucional publicado, com fonte e revisão | pergunta, resposta, período e citação | história e continuidade | livre | fonte | item privado ou de ingestão |
| /portal · novidades | publicações destinadas ao perfil | somente fonte publicada verificável | período e resumo | consultar ou informar lacuna | livre | aviso | commits e planos internos |
| /equipe-ia | WorkersAccessGate e workers-orchestrator | ai_workers_can_access e senha preservados | nenhum histórico compartilhado | nenhuma execução pela AI | barreiras originais | nenhum | conta comum, executor administrativo |

## Critérios de revisão

- A função real de gravação está em modo invocador. Ela verifica autoria, seleção, repetição, versão e resultado sob RLS. Manter a confirmação nesse caminho, inclusive o encaminhamento ao Restaurante.
- O vínculo de responsável usa `org_member_user_id` e `person_id`. Convidados de subevento têm nome textual, insuficiente para atribuir identidade. Responder com essa limitação.
- As permissões financeiras continuam dependentes de `financial_can`. A função genérica `has_capability` trata operadores como amplos e não substitui os controles comerciais ou financeiros.
- Revisar os dados na fronteira HTTP e na fala. Contas sintéticas, gravações e medições precisam indicar o ambiente. Não usar dados comerciais reais como evidência pública.
