# Materiais e inventário

## Contrato da migração 0064

Entradas por `infra_command`, com o contexto e a mesma chave de operação nas retentativas. Toda gravação devolve `id` UUID. Fichas editáveis devolvem `version`. Valores monetários só chegam a quem possui `cost`. Endereços, variantes, patrimoniais e protocolos são referências do contexto. Ler `infra_read` depois de gravar. Datas e horários seguem o contrato da comissão. Quantidades positivas devem respeitar a precisão da variante. Campos com `?` são opcionais.

### Comandos

| Ação | Dados enviados em p_data | Efeito |
| --- | --- | --- |
| depot | code, label, kind (depot, room, box, shelf, bin), owner_id pessoa, access_rule, parent_id? | Novo endereço ativo. A raiz é depot. Um filho exige pai ativo. |
| depot | id, version, active, reason | Ativa ou desativa. Esvaziar o endereço e desativar descendentes antes. |
| item | code, label, category, kind (consumable, reusable, tool, equipment), unit, digits (0 a 3), specification, serialized boolean | Cria variante. Para reutilizar o mesmo catálogo, informar catalog_id no lugar de label, category, kind, unit, digits e serialized. Retorna também catalog_id. |
| asset | item_id, depot_id, code, serial?, meter_type?, capacity?, capacity_unit?, condition? (fit, inspection, damaged), value?, reason, confirmed | Cadastro individual de patrimônio já existente, com ajuste inicial autorizado por adjust. Para medidor informar série, tipo de compatibilidade e capacidade documentada com unidade. Para compra, usar receive. |
| count | item_id, depot_id, counted, cutoff (timestamptz), reason, value? | Contagem do estoque apto no endereço, inclusive zero. value é custo unitário de apropriação do estoque legado, só com cost. Em itens serializados, primeiro cadastrar cada patrimônio. |
| approve_count | id, version, reason, confirmed, approve? (false devolve para recontagem) | Revisão com adjust. Confere se houve movimento após o corte. Se aprovado, lança o ajuste uma vez. |
| requisition | item_id, quantity, needed_on?, phase? (plan, request), work_id?, request_id?, reason | Previsão ou requisição. Aceita também coord. Para confirmar uma previsão, usar id, version, phase=request, reason. |
| order | supplier_id, document, due, work_id?, request_id?, quote_id?, lines[] de item_id, quantity, unit_price, freight?, discount?, requisition_id?, quote_item_id?, confirmed | Com cost, registra o pedido interno e compromisso. Cotação exige escolha, mesmo fornecedor e obra, uma linha por item da proposta, com preços e frete do banco. Sem mensagem, contratação ou pagamento. |
| receive | order_item_id, depot_id, document, quantity, lot_code?, assets?[], confirmed | Recebimento aceito de uma linha. Uma entrega parcial usa referência de documento própria. O mesmo documento não credita a mesma linha duas vezes. assets[] contém code, serial?, meter_type?, capacity?, capacity_unit? de cada unidade serializada. Retorna id do recebimento e cost_id. |
| return_purchase | id do recebimento, depot_id, quantity, asset_id?, document, reason, confirmed | Devolução ao fornecedor com estorno proporcional vinculado ao recebimento e pendência reaberta. |
| reserve | item_id, depot_id, quantity, asset_id?, starts_at?, ends_at?, work_id?, request_id?, reason | Reserva de saldo. Para patrimônio avulso, intervalos finitos e sem sobreposição. |
| release | id da reserva, reason | Libera reserva avulsa. Empréstimos e instalações têm fluxo próprio. |
| transfer | item_id, depot_id, destination_id, quantity, asset_id?, pickup_id?, reason, document? | Transferência interna. A ação de retirada envia a reserva em pickup_id e o banco confere se continua ativa para aquele endereço. Para transportar ao ciclo seguinte, informar destination (contexto), destination_item_id, destination_id e confirmed. |
| move | item_id, depot_id, quantity, asset_id?, mode (consume, field), work_id? ou request_id?, location_id?, custodian?, reservation_id?, reason, document? | Consumo definitivo ou envio provisório ao campo. Exige frente, demanda ou local. Em uso provisório, indicar custodian. Ao usar reserva, informar sua quantidade integral. |
| condition | item_id, depot_id, quantity, asset_id?, prior, condition, reason, confirmed | Transição física entre fit, inspection, damaged e lost. Registrar perda não efetua baixa. |
| write_off | item_id, depot_id, quantity, asset_id?, prior (damaged, lost), reason, confirmed | Baixa definitiva de avaria ou perda. Exige adjust. |
| reverse_move | id do movimento, reason, confirmed | Contramovimento integral de transferência interna, uso provisório, condição ou consumo, preservando a origem e o rateio. Só se a posse ainda permitir. |
| collect | id da saída ao campo, quantity, depot_id?, condition (fit, inspection, damaged, lost, consumed), reason, confirmed | Recolhimento parcial ou total. Escolher destino para tudo que retorna fisicamente. |
| collect | work_id, version da obra, reason, confirmed | Confirma o fim da desmontagem de obra provisória já encerrada e sem saldo em campo ou empréstimos abertos. |
| loan | borrower, recipient, contact, purpose, due_at, work_id?, request_id?, location_id?, lines[] de item_id, depot_id, quantity, asset_id?, notes? | Reserva os itens e cria minuta. O termo usa a versão aprovada vigente. Não há saída nesta etapa. |
| issue_loan | id, version, template_id, file_id, confirmed | Efetiva retirada mediante comprovação do aceite do termo homologado. Anexar o PDF do termo aceito com kind loan e loan_id antes de emitir. Não assina por terceiros. |
| cancel_loan | id, version, reason, confirmed | Cancela preparação e libera reservas. |
| loan_note | id, version, reason | Registra contato manual de cobrança. |
| return_loan | id, version, confirmed, lines[] de loan_item_id, quantity, depot_id?, condition (fit, inspection, damaged, lost), notes? | Devoluções parciais, inclusive condições diferentes para a mesma linha. Só encerra quando nada resta com o tomador. A perda fica em análise até baixa autorizada. |

A regra de (work_id, request_id) é de alternativa. O documento da saída e o motivo são internos. Nunca embutir nome ou contato em QR. Para localização via câmera, use um vínculo autenticado para `materiais?tipo=material&id=...` ou `tipo=ativo` e a alternativa de pesquisar por código, série ou endereço.

### Leituras

Uma página tem `{total,rows}`, aceita `q`, `offset` e `limit` (1 a 150). Filtros por UUID incluem `id`. Datas de intervalo em `from` e `to`, com final exclusivo.

| Consulta | Retorno |
| --- | --- |
| depots | Página de {id,code,label,kind,parent_id,owner_id,owner,access_rule,active,path,version,counted,covered,expected}. Filtrar por active. covered e expected são contagens de variantes inventariadas e do catálogo. |
| stock | Página de {id,catalog_id,code,label,category,kind,unit,digits,specification,serialized,planned,requested,ordered,received,outstanding,physical,reserved,free,field,loaned,installed,inspection,damaged,lost,written_off,consumed,collected,overdue,needed,addresses[],reservations[],last_photo_id}. addresses[] fornece depot_id, label, code, physical, reserved, free, inspection, damaged, counted. reservations[] fornece id, quantity, depot_id, asset_id, work_id, request_id, purpose, starts_at, ends_at. Filtros depot_id, category, kind, unit, serialized, state (short, uncounted, overdue, field), asset_id. physical conta apenas aptos. outstanding mede o que falta receber de pedidos. needed desconta recebimentos do plano ou requisição. |
| stock_summary | Contagens de variantes pending, overdue, field e unreviewed correspondem a stock com state short, overdue, field e uncounted. by_unit traz totais físicos separados por unidade. |
| assets | Página de {id,item_id,code,label,serial,condition,custody,depot_id,depot,location_id,version,meter_type,capacity,capacity_unit,available,value,last_photo_id}. Filtros item_id, depot_id, available, meter_type, from, to. |
| counts | Página de {id,item_id,label,unit,depot_id,depot,counted,expected,difference,cutoff,reason,state,version,review_reason}. Filtrar por state (pending, approved, rejected), item_id, depot_id. |
| requisitions | Página de {id,item_id,label,code,unit,quantity,phase,needed_on,reason,work_id,request_id,work,ordered,received,outstanding,version}. Filtros work_id, request_id, item_id e phase. |
| orders | Página de {id,supplier_id,supplier,work_id,work,request_id,document,due,open,late,lines[]}. Cada linha inclui id, item_id, code, label, unit, quantity, serialized, received, outstanding, amount, receipts[] com id, document, quantity, depot_id, returned, lot_code, at. Filtros work_id, request_id, supplier_id, item_id, state (open, late, done). |
| movements | Página de {id,item_id,label,code,unit,quantity,kind,asset_id,asset_code,depot_id,depot,destination_id,destination,reason,document,work_id,request_id,loan_id,location_id,author,at,prior,condition,reversed_id,reversible,basis,basis_partial}. Base de custo e indicação de cobertura parcial dependem de cost. Filtros de origem por item_id, asset_id, depot_id, work_id, request_id, loan_id, kind e período. |
| loans | Página de {id,code,borrower,recipient,due_at,issued_at,closed_at,state,overdue,work_id,request_id,version}. Filtros state (draft, issued, closed, cancelled, overdue), work_id, request_id. |
| loan | Ficha por id. Acrescenta contact, purpose, location_id, template (id, title, body, version, approved_at), file_id, lines[] (id,item_id,code,label,unit,quantity,remaining,asset_id,asset_code,depot_id,depot,notes), returns[] (id,loan_item_id,quantity,condition,depot,notes,at,author), notes[] (reason,at,author). |
| collection | Página de {id,kind,item_id,code,label,quantity,unit,sector,place,work_id,request_id,location_id,asset_id,asset_code,loan_id,assignment_id,custodian}. kind é field, loan ou installed. IDs de empréstimo e medidor encaminham aos próprios fluxos de baixa. Filtros sector, work_id, request_id, item_id, asset_id. |
| forecast | Por item_id, source opcional (contexto histórico), from, to, mode, discipline, demand?, margin?, due?, early_percent?, lead_days?. Retorna {item_id,code,label,unit,source,physical,held,free,firm,applied,recovered,lost,moved,peak,demand,margin,required,buy,early,lead_days,quote_by}. Cada unidade é calculada separadamente. |

### Arquivos por origem

`file` recebe bytes em Base64, mime, kind e caption. A imagem pode trazer thumbnail JPEG. O ID retornado ainda é temporário. Em `file_commit`, informe id e o vínculo abaixo. O banco verifica classe, permissão e escopo dos pais antes de confirmar. Leitura, impressão e download usam as mesmas permissões.

| kind | Vínculo em file_commit | Gravação | Leitura |
| --- | --- | --- | --- |
| loan | loan_id obrigatório. Para entrega, informar o ID do PDF confirmado em issue_loan. | stock | stock ou audit |
| stock | item_id, asset_id ou movement_id. Se usados juntos, devem corresponder a uma mesma variante e movimentação. | stock | stock ou audit |
| order | order_id. A empresa e a obra adicionais precisam coincidir. | cost | cost |
| receipt | receipt_id. Comprovante do recebimento financeiro. | cost | cost |
| meter | assignment_id, entry_id, asset_id ou point_id. Os vínculos precisam coincidir. | technical | technical |

A conferência física do recebimento continua disponível com `stock`, inclusive por referência ao documento do pedido. A imagem do patrimônio pode ser anexada nessa etapa com `kind=stock`. O comprovante financeiro fica com quem recebeu concessão de custos. Uma versão nova usa `previous_id` e herda os vínculos do registro anterior, mesmo que alguém tente informar outra origem.


### Escopos e conciliação

Em **Saldos**, a necessidade reúne previsões e requisições mais os pedidos avulsos, descontados os recebimentos líquidos até a data de corte. Vincular uma linha de pedido à requisição impede contá-la duas vezes. Uma compra avulsa recebida para o almoxarifado preserva a pendência de uma obra que ainda aguarda material. O filtro por período restringe o fluxo recebido, enquanto a necessidade e o saldo usam a posição na data de corte.

Em **Patrimônios → Reservas**, uma unidade devolvida em outro depósito mantém o endereço previsto de retirada. O saldo do depósito que recebeu a unidade desconta a reserva uma vez. Se o patrimônio estiver apto, escolha **Transferir para retirada** e confirme a chegada no endereço agendado. Uma mudança na reserva exige nova conferência. A retirada permanece vinculada à mesma reserva.

Na passagem de edição, uma transferência pode consumir vários lotes. A referência de cada lote no destino conserva a quantidade, a base conhecida e o vínculo com a saída de origem. O histórico apresenta “parcial” quando há lotes com valor desconhecido. A transferência e o uso desses itens preservam o desembolso na edição original.

- `stock` registra operações físicas e termos. `adjust` aprova contagem e baixa e também é necessário para cadastrar patrimônio antigo. `cost` autoriza valores, pedidos e rateios. Informar valor em contagem ou patrimônio exige essa concessão adicional. Coordenação pode requisitar, acompanhar e conferir. Tomadores e arquivos dos termos só aparecem com `stock` ou `audit`.
- A entrada aceita usa o valor proporcional já aprovado no pedido. O operador do depósito confirma quantidade e documento. O último recebimento absorve o arredondamento em centavos. O recebimento gera uma posição por lote. Baixa, transferência e devolução são rastreadas nas duas pontas por `movement_parts`. O uso posterior gera rateio do lançamento original quando aplicável. A fração consumida usa o saldo remanescente do lote. No ensaio de R$ 1,00 dividido em três cortes, os valores foram R$ 0,33, R$ 0,34 e R$ 0,33. Após estornar e reaplicar o segundo corte, o total permaneceu R$ 1,00. Nenhuma tabela financeira externa participa da operação.
- As reservas de quantidade reduzem o saldo apto imediatamente. Patrimônios têm agenda com início inclusivo e término exclusivo. Material devolvido para vistoria, avariado, perdido ou baixado não fica disponível. A passagem a outra edição exige existência e autorização nos dois contextos, o mesmo projeto, edição posterior e variante compatível. Uma referência de patrimônio acompanha a transferência.
- A previsão agrupa somente a mesma variante e unidade. O pico de uso considera o saldo em campo na abertura do intervalo. A compra desconta o saldo apto livre e os pedidos firmes com entrega compatível, aplica a margem informada e limita a necessidade mínima a zero. Nenhuma simulação gera pedido.

## Verificação local

Execução em 23/12/2026 no PostgreSQL 17.6 privado, com `INFRA_TEST_SOCKET` preparado por `scripts/infraestrutura/local-db.mjs`. Cada programa usa base de ensaio própria e compara o estado de 22 relações externas antes e depois. Executar `node scripts/infraestrutura/<programa>.mjs`. Estes resultados cobrem banco e RPCs, sem atestar navegador, publicação ou entrega a fornecedor.

| Caso | Programa | Evidência observada |
| --- | --- | --- |
| O01 | stock-flow | Obra provisória sem prazo, execução encerrada com recolhimento pendente, saídas e destinos conferidos até o encerramento. |
| O04 | stock-orders | Duas entregas totalizaram R$ 1.000. Atribuições de R$ 600 e R$ 400 preservaram o total. Com referência de R$ 1.500 e compromisso distinto de R$ 200, restaram R$ 500 e R$ 300 após compromissos. |
| O05 | stock-flow | 500 m pedidos, 300 m recebidos, 120 m aplicados e 40 m reservados. Foram conferidos 200 m por receber, 180 m físicos e 140 m livres. |
| O06 | stock-flow | Transferência de 30 e duas sessões concorrendo por 20 cada. Uma saída aceita, sem saldo negativo. Saldos conferidos contra cada perna dos movimentos. |
| O04, O05, O06 | stock-reconciliation | Compra avulsa de 10 m preservou a requisição de 10 m da obra. Após recebimento de 5 m e devolução de 2 m, faltaram 7 m. Na passagem de 15 m, três lotes mantiveram R$ 20, R$ 6 e valor desconhecido. Aplicação e estorno de 11 m preservaram R$ 26 na origem e R$ 0 de gasto novo. Uma unidade devolvida em outro depósito manteve a reserva, inclusive na consulta pelo corte histórico. |
| O07 | stock-loan | De dez itens, seis voltaram aptos, dois avariados e dois continuaram com o tomador. Rejeições de excesso, dupla posse e modelo substituído. |
| O08 | stock-orders | Conferência de fornecedor e linhas de proposta, entregas parciais concorrentes do mesmo documento, repetição por chave, devolução parcial, reposição e reversão integral diante de série duplicada. A conversão de demanda é testada em works. |
| Controle | stock-setup | Recusa de autoaprovação de contagem, precisão inválida, endereço inativo e patrimônio duplicado. Nenhuma despesa gerada em saldo inicial. |
| Volume | stock-volume | 2.504 variantes, conferência por unidade, filtro de variante, plano do livro de movimentos e seis páginas de 30 linhas por RPC. |

O primeiro plano de `stock_totals` estimou uma linha, retornou 2.504 e levou 963,069 ms no `EXPLAIN ANALYZE`. O ajuste local de `plan_cache_mode` na função passou a planejar para os parâmetros efetivos. Na repetição com o mesmo tamanho de ensaio, o total levou 18,035 ms sem bloco temporário escrito e a busca indexada de movimento levou 0,014 ms. As seis páginas levaram 25,3 / 24,6 / 24,8 / 24,8 / 24,9 / 26,0 ms pelo socket local, com mediana de 24,85 ms. Os tempos não incluem rede externa nem desenho da página.

Na repetição após as correções de reservas e lotes, o plano calculou os 2.504 saldos em 20,439 ms e a consulta indexada em 0,012 ms. As seis páginas levaram 28,1 / 30,4 / 30,6 / 30,8 / 28,7 / 31,3 ms, com mediana de 30,5 ms. Uma execução simultânea ao Chrome variou de 40,5 a 73,1 ms. Nenhum dos dois planos escreveu blocos temporários.

### Conferência no navegador

Com a configuração local descrita em [Experiência](./EXPERIENCIA.md), execute `node scripts/infraestrutura/stock-pickup-browser.mjs`. O teste usa Chrome com tela emulada de 375 × 812 e uma segunda sessão de 1366 × 900. A sessão de portal é isolada e as operações usam PostgREST e PostgreSQL locais. Uma transferência registrada pelo celular manteve o patrimônio reservado depois da recarga e na sessão de conferência. As 22 relações externas permaneceram iguais. A pasta `INFRA_EVIDENCE` recebe as capturas `stock-retirada-antes-375.png`, `stock-retirada-confirmar-375.png` e `stock-retirada-depois-1366.png`.
