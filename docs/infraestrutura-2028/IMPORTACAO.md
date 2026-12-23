# Importação histórica

A concessão `cost` no contexto atual habilita a importação, conferência, consulta, exportação e reversão. A edição indicada no lote pertence à fonte histórica. Assim, o relatório de 2026 pode ser guardado como referência no contexto de 2028. O sistema mantém essa fonte separada da operação corrente e de lançamentos financeiros. Uma referência histórica não cria pedidos, medições, compras, voluntários ou fornecedores fictícios.

## Contrato da tela

1. `infra_read('history',{mode:'model'})` devolve `{columns,metrics,disciplines,suppliers,max_rows}`. Cada coluna informa key, label, required e description. Cada métrica informa id, label, unit (null se livre) e digits. Os mapeamentos usam listas de {id,label}. O cabeçalho de CSV é `reference;date;label;value;discipline;supplier`. Exibir o dicionário e o botão de baixar modelo com cabeçalho vazio, sem valores inventados.
2. `infra_read('history',{mode:'preview',...lote})` verifica as linhas sem gravar. A resposta inclui `{valid,digest,errors,rows,pending,previous,duplicate_id,count,subtotal,total,remaining}`. Cada erro contém row, field e message. A linha 0 indica problema no lote. A primeira linha de dados é 2, após o cabeçalho. `pending` traz pares {kind,source}, onde kind é discipline ou supplier, para mapear nomes não identificados. `previous` é nulo ou {id,version,total,remaining,granularity}. `duplicate_id` indica lote equivalente já registrado. O resumo devolve a soma das linhas desta entrega, o total consolidado da cobertura e a parcela agregada ainda sem detalhamento.
3. Após prévia válida e revisão, enviar o arquivo-fonte por `file` com kind history, sem file_commit. Usar `infra_command('import',{...lote,digest,file_id,confirmed:true})`. O servidor refaz a prévia sob trava, confere o resumo, vincula o arquivo temporário de autoria do operador e grava o lote em uma transação. Retorna `{id,version,duplicate,total,remaining}`. Repetir a mesma chave com o mesmo corpo em caso de queda. Se a prévia já identificou duplicate_id, abrir o lote existente.
4. `infra_read('history',{})` ou mode list devolve `{total,rows,totals,excluded}`. Filtros opcionais edition, metric, unit, coverage, q, from, to, state, limit e offset. state aceita active (padrão), superseded, reversed ou all. O histórico lista 30 lotes por página, até 100. Os totais contam apenas a versão atual de cada cobertura, independentemente do filtro de histórico. Cada total traz edition, metric, unit, total, groups, remaining e partial. O campo excluded conta coberturas que atravessam a borda do período e não podem ser recortadas com precisão.
5. `infra_read('history',{mode:'batch',id})` devolve os campos de um lote mais rows, effective e history. rows mostra as linhas recebidas. effective discrimina as linhas em vigor naquela versão, incluindo eventual saldo sem detalhe. history lista revisões da mesma cobertura. Cada registro da lista inclui id, version, edition, metric, unit, coverage, start_on, end_on, granularity, source, source_key, file_id, previous_id, state, count, subtotal, total, remaining, author, at, reason, reversed_at e reversal_reason. O arquivo é consultado por `infra_read('file',{id:file_id})`.
6. `infra_command('reverse_import',{id,version,reason,confirmed:true})` desfaz apenas a versão ativa. A anterior volta a valer. A primeira versão revertida deixa a cobertura sem saldo vigente. Os arquivos e históricos permanecem preservados. A resposta inclui id e restored_id, nulo quando não havia versão anterior.

## Corpo do lote

| Campo | Regra |
| --- | --- |
| edition | Edição da fonte, inteira de 2000 a 2200. |
| source | Nome ou referência legível do relatório recebido. |
| source_key | Chave estável desse lote na origem, sem reaproveitar para outro conteúdo. |
| coverage | Identificador estável do escopo que o relatório cobre, por exemplo um centro de custo. Identifica a mesma cobertura em todo detalhamento posterior. |
| start_on, end_on | Datas civis AAAA-MM-DD de início inclusivo e fim exclusivo da cobertura. Não derivar a data a partir do ano da edição. |
| metric, unit | Métrica do dicionário e unidade correspondente. Valores em reais usam BRL. Quando unit for livre, exigir unidade explícita. |
| granularity | aggregate para um total gerencial, partial para detalhar parte de um agregado existente, detail para um conjunto detalhado integral. |
| rows | Até 500 objetos de {reference,date?,label,value,discipline?,supplier?}. reference é o identificador original de linha. Date em AAAA-MM-DD, obrigatória para detalhe e opcional no total. Value decimal não negativo com vírgula ou ponto, sem separador de milhar. |
| mappings | Opcional, com `{disciplines:{'Nome na origem':'uuid'},suppliers:{'Nome na origem':'uuid'}}`. Correspondência exata única por nome dispensa mapeamento manual. O sistema não cria cadastros durante a importação. |
| previous_id, reconcile, reason | Para detalhar ou substituir uma cobertura já existente, informar o id do lote ativo, reconcile=true e motivo. O primeiro ensaio de prévia sem esses campos já identifica previous. |

Uma entrega aggregate recebe exatamente uma linha. Partial preserva o total anterior, subtrai o valor das novas linhas do saldo agregado e mostra o saldo ainda não detalhado. A soma dessas linhas não pode exceder esse saldo. Detail informa o detalhamento integral, substituindo o total ou o recorte anterior mediante confirmação explícita. A edição, a métrica, a unidade, o período e a cobertura devem corresponder ao lote anterior. Períodos sobrepostos de uma mesma cobertura não são aceitos implicitamente.

Para uma nova revisão, usar outra source_key, preservando coverage. A nova prévia invalida a confirmação anterior quando dados, mapeamentos ou saldo anterior mudam. Na exportação das colunas textuais, neutralizar fórmulas e identificar a situação parcial de cada cobertura.


## Evidência O09 em PostgreSQL isolado

O ensaio `node scripts/infraestrutura/history.mjs` no PostgreSQL 17.6 aprovou a prévia sem publicação, os erros por linha e o bloqueio de sobreposições. Dois envios simultâneos do mesmo agregado sintético de R$ 1.000 produziram uma única cobertura. Um detalhe de R$ 400 deixou R$ 600 no saldo agregado, com R$ 1.000 na consulta consolidada. Novos detalhes, substituição integral e reversão em ordem inversa preservaram a fonte, o histórico das versões e o total de cada etapa. A autorização de leitura do arquivo foi reavaliada após troca de perfil. Nenhum pedido, compra ou lançamento financeiro foi gerado. A base inclui apenas dados artificiais e o ensaio não comprova a carga de um arquivo oficial da comissão.
