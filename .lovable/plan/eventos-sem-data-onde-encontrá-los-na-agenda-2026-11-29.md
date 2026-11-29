# Eventos sem data: onde encontrá-los na Agenda

## O que foi verificado

- O evento "teste" foi salvo normalmente (criado em 29/11 às 02:25, ciclo 2028, situação Solicitado, sem data). Ele não se perdeu.
- Hoje, nenhuma visão da Agenda lista eventos sem data:
  - Linha do tempo e Calendário recebem apenas eventos com data.
  - Eventos concluídos só mostra os sem data que já foram concluídos.
  - Pendências mostra apenas atrasados (regra definida anteriormente e mantida).
  - O filtro "Sem data" e os atalhos "pendências sem data" levam para Pendências, que não os exibe.
- Existem 31 eventos nessa situação (26 criados no sistema e 5 vindos de planilha), todos invisíveis hoje.

## O que será feito

1. Nova visão "Sem data" na Agenda
   - Uma aba própria, ao lado de Pendências, no computador e no celular, com contador de quantos eventos aguardam data.
   - Lista compacta, agrupada por ciclo (2026, 2027, 2028), do mais recente para o mais antigo, com título, área, responsável e local.
   - Cada item abre o evento e tem o atalho "Definir data", que abre a edição direto no campo de data.
   - Ao receber uma data, o evento sai dessa lista e passa para a Linha do tempo e o Calendário automaticamente.
   - Busca e filtros (área, responsável, categoria) continuam valendo nessa visão.
   - Mensagem de lista vazia quando não houver nenhum.

2. Filtro e atalhos apontando para o lugar certo
   - Escolher "Sem data" no recorte temporal dos filtros abre a nova visão.
   - Os atalhos "sem data" da Linha do tempo (computador e celular) e do Dashboard passam a abrir a nova visão, não mais Pendências.
   - Na Linha do tempo, um aviso discreto "N eventos sem data" aparece quando existirem, levando à nova visão.

3. Aviso logo após salvar
   - Ao criar ou editar um evento deixando-o sem data, aparece a confirmação "Evento salvo sem data" com o botão "Ver em Sem data".

4. Pendências permanece como está
   - Continua mostrando apenas atrasados, sem a seção "Sem data definida" que foi removida a seu pedido.

## Detalhes técnicos

- `types.ts` / `cronogramaViews.ts`: novo valor de visão `no_date` (rótulo "Sem data"); `undated` continua sendo a visão Pendências para não quebrar links existentes (`?view=undated`).
- `CronogramaSideNav.tsx`, `CronogramaViewTabs.tsx`, `MobileViewSwitcher`: incluir a nova visão.
- `CronogramaEventosPage.tsx`: `eventsForView` usa `eventBuckets.undated` para `no_date`; `onOpenUndated` e o drilldown do Dashboard (`cronograma-dashboard-selectors.ts`) passam a apontar para `no_date`; mudança do filtro `period` para `undated` troca a visão; toast pós-salvar quando `!event.date`.
- Novo `NoDateBoard` em `CronogramaBoards.tsx` reutilizando a linha `.cronograma-undated-row` já existente em `EventCards.tsx`.
- `CronogramaTimelineBoard.tsx` / `MobileCronogramaTimeline.tsx`: o aviso de sem data usa a contagem de `allEvents` (o bucket da linha do tempo nunca contém sem data, por isso a seção atual nunca aparece).
- Testes: classificação (`classifyCronogramaEvent` → sem data não concluído cai em `no_date`), resolução da visão pela URL e Pendências continuando só com atrasados.
- Sem mudança no banco de dados.
- Atualizar a memória da regra de Pendências para registrar a visão "Sem data" separada.
