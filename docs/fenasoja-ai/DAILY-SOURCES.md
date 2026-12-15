# Leituras da recepção diária

A Edge usa o JWT do visitante. `fenasoja_ai_scope` verifica a sessão e o vínculo ativo na organização. A regra privada de estreia só orienta a ordem dos assuntos e o texto. O cartão, a abertura do destino, a explicação e a leitura local passam por nova consulta. Uma mudança no resultado invalida o cartão anterior.

## Matriz de acesso e destino

| Assunto | Autorização e fonte | Ação |
| --- | --- | --- |
| Minha agenda | `scope.agenda` e RLS. Criação própria, responsabilidade direta ou em subevento vigente, ou acompanhamento do local, conforme a Agenda | Abre o evento por ID |
| Comissão e Soy Summit | Responsabilidade ativa da pessoa, comissão vigente, catálogo, `unit_ok`, RLS e vínculo explícito do evento | Abre o evento na agenda da comissão ou a área autorizada |
| Mudança | Mesmas permissões da Agenda e acesso a `cronograma_evento_logs`. A última versão registrada precisa corresponder ao evento atual | Abre o registro atualizado |
| Logística | Membro ativo de Logística, Hotelaria e Turismo e `unit_ok`. Mesma equipe, organização, RLS e ciclo 2028 de `useTasks` | Abre a aba Todas do checklist com `pendentes=1`. Limpar remove o filtro |
| Restaurante e Arena | `venue_get_permissions` e `fenasoja_ai_venue`. Apenas a próxima reserva confirmada que bloqueia o espaço | Abre a programação |
| Soja Store | Membro ativo e acesso à comissão | Abre a visão geral |
| Comercial interno | Projeto ativo de `fenasoja_ai_scope`, acesso ao mapa e `map.analytics.view` | Abre a Dashboard Comercial |
| Comercial da presidência | Segmento concedido por `president_map_scopes`. Inventário de `president_map_inventory` sem preços ou movimentos | Abre o segmento na visão de presidência |
| Movimentos | Além da visão interna, `map.manage_sales` e `_commercial_analytics_access` do projeto. Contagem de documentos requer ainda `map.manage_contracts` | Integra o cartão comercial |
| Mês encerrado | `scope.agenda` e conjunto inteiro de eventos e vínculos visíveis por RLS | Abre a Agenda em concluídos, filtrada por `completedMonth`. Limpar mês restaura o arquivo geral |
| História | Consulta institucional já existente, com fontes e estado editorial aceitos | Abre a resposta da base |

As [RPCs de leitura](../../scripts/fenasoja-ai/daily-sources.sql) têm caminho de busca fixo e execução restrita a autenticados. A única leitura nova com direitos do proprietário agrega movimentos comerciais. Ela verifica usuário, organização, projeto, capacidades e acesso à análise antes de ler as relações privadas. Aceita só a organização e devolve contagens, referência de projeto e período. A síntese externa recebe apenas a introdução autorizada, sem conteúdo operacional.

## Como interpretar os números

O relógio é o de São Paulo. A mudança cobre compromissos até sete dias adiante e compara o estado anterior à primeira edição desde a última apresentação confirmada nessa organização com o estado vigente. Se o dado voltou ao valor original, a alteração perde prioridade. O próximo compromisso em até 60 minutos precede os demais horários. Leituras independentes ocorrem em paralelo e expiram individualmente. Falha de leitura suprime a fonte. Uma falha na série comercial ainda permite o retrato atual.

O fechamento conta IDs distintos de `cronograma_eventos` com `status = 'concluido'` e data exata de início no mês anterior. Inclui o primeiro dia e exclui o primeiro dia do mês corrente. Passar do prazo pode fazer a Agenda exibir um item encerrado por data, mas isso não comprova realização. Subeventos, calendários paralelos e convites não acrescentam eventos. Registros sem comissão continuam no total. Quando cada evento vinculado tem uma única comissão principal, ela recebe a contagem. Caso contrário, cada par evento e comissão vigente conta uma participação. Todas as líderes empatadas recebem o mesmo valor. O universo exibido é o dos eventos visíveis.

Para o inventário, [commercial.ts](../../supabase/functions/_shared/fenasoja-ai/commercial.ts) usa a mesma agregação da [Dashboard Comercial](../../src/features/commercial-map/dashboard/commercialDashboardAnalytics.ts). O [gerador](../../scripts/fenasoja-ai/dashboard.mjs) mantém o artefato compartilhado. Cessões e indisponíveis ficam fora do denominador. Venda em aberto, negociação, disponível e vendido são estados distintos. Preços, compradores e recebimentos não participam da consulta automática.

A série usa o primeiro ciclo de assinatura comprovada do [relatório comercial](../../supabase/migrations/20261021223000_commercial_sales_analytics.sql), itens daquele ciclo ainda válidos e espaços comercializáveis. Desconsidera estornos, cancelamentos e assinaturas legadas sem comprovação. Um pedido com cinco lotes conta uma venda e cinco espaços. Um documento ativo vinculado aos cinco espaços conta uma vez. Aberturas de negociações usam a data de criação e excluem canceladas. A semana começa na segunda-feira e termina no instante da consulta. A comparação volta sete dias com o mesmo horário civil. Inconsistência temporal recente suprime a série.

O cadastro de fornecedores da Soja Store trata quantidade mínima de compra. Não há nessa fonte um limite para alerta de estoque. Também não foi localizado um feed autorizado de novidades do sistema. A recepção evita afirmar baixa, mudança ou novidade nesses casos.

## Verificação local

Com PostgreSQL descartável e o ambiente de [QA](./QA.md) configurado, execute os testes abaixo. O primeiro roteiro usa dados sintéticos, incluindo 67 eventos, empate, mudança de horário, revogação de acesso, uma venda de cinco lotes, cessão e estorno.

O segundo passa pelo manipulador HTTP da Edge, RLS, assinatura de contexto e um sintetizador simulado. Cobre as dez personalizações nos quatro horários de fronteira, homônimo, tom neutro, aparelhos concorrentes, revogação de voz e troca de permissão. Para testar sete dias por pessoa, o roteiro recua as datas dos recibos e dos registros de atividade no banco descartável. O servidor continua calculando a data civil. Ao final, verifica que uma solicitação de criação de evento só grava após confirmação pelo fluxo de revisão.

```sh
AI_QA_SOCKET=/tmp/fena-ai node --import tsx scripts/fenasoja-ai/daily-sources-test.mts
AI_QA_SOCKET=/tmp/fena-ai node --import tsx scripts/fenasoja-ai/daily-test.mts
node node_modules/vitest/vitest.mjs run src/features/fenasoja-ai/DailyChecklist.test.tsx src/features/fenasoja-ai/DailyMonth.test.tsx src/test/cronogramaTimeline.test.tsx
```

O [procedimento de banco](./DAILY-DB.md) descreve a geração da migração e sua reversão. O arquivo de fixtures só é usado no banco descartável.
