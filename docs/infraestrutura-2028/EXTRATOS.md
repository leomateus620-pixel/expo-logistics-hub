# Relatórios · origem dos indicadores

A tela chama `infra_read(contexto,'report_lines',filtro)`. A mesma função entrega as páginas para consulta, PDF e CSV. O contexto vem da sessão e da edição autorizada. Nenhum identificador de usuário, nome de contato ou segredo de acesso é parâmetro de navegação.

```ts
type Extrato = {
  section: string
  columns: string[]
  units: string
  clock: string
  total: number
  rows: { id: string; link: string | null; cells: (string | number | null)[] }[]
}
```

O filtro recebe `section`, `sector`, `from`, `to`, `limit` e `offset`. As datas opcionais são instantes com fuso, início inclusivo e fim exclusivo. O padrão é 30 registros por página, limitado a 100. `subset` seleciona um recorte do indicador sem alterar o saldo de outra série. Em atendimento há também `service` e `state` na data de corte. As causas usam `cause` apenas em `reasons`. Em material, `unit` restringe uma unidade.

Datas já estão no horário de São Paulo. Valores monetários e quantidades são números, sem arredondamento visual aplicado na consulta. A interface formata em português, protege texto do CSV contra fórmulas e conserva células nulas quando não há medição. Em PDF, dividir tabelas largas em grupos repetindo a coluna de identificação e o cabeçalho. Para exportar, congelar o filtro escolhido, conferir o mesmo `revision` do envelope a cada página e reiniciar a leitura se ele mudar.

## Atendimento

| section | O que conta | Correspondência no indicador |
| --- | --- | --- |
| received | Protocolos distintos abertos no intervalo | received |
| completed | Protocolos com conclusão válida no intervalo | completed |
| cohort_done | Recebidos no intervalo e concluídos até o corte | cohort_done |
| pending | Protocolos ainda abertos no corte | pending |
| consolidated | Contatos adicionais e protocolos reunidos | consolidated |
| queue | Passagens abertas no corte | queue |
| initial_queue | Saldo que atravessou o início do intervalo | initial_queue |
| waiting | Passagens encerradas no intervalo | waiting.n |
| visits | Chegadas efetivas ocorridas no intervalo | visits |
| returns | Último retorno de cada pedido com nova visita no período | returns |
| first_closed | Primeiras visitas encerradas | first_closed |
| first_resolved | Primeiras visitas com solução | first_resolved |
| reasons | Impedimentos encerrados por causa | reasons[cause] |
| first | Abertura até primeira chegada | first.n |
| total | Abertura até conclusão válida | total.n |
| service | Serviço entre início ou chegada e encerramento | service.n |
| exhibitor, internal | Esperas encerradas por correção do expositor ou da feira | exhibitor.n, internal.n |

Em espera, a coluna de saída fica vazia quando a passagem ainda estava aberta. Os segundos correspondem ao tempo transcorrido até o instante exibido. Uma visita que só terminou depois do corte não tem resultado, causa ou duração definitiva no extrato anterior. O profissional de campo vê as demandas de sua atribuição ativa. Para consulta sem ficha, o servidor omite o link. Sem setor confirmado pela equipe, exibe “A conferir” e não indexa o texto livre do público.

## Obras, recursos, redes e controle

| section | Cada linha | subset opcional | Permissão |
| --- | --- | --- | --- |
| portfolio | Uma obra no período com suas exceções | active, critical, overdue, measured, collection | view |
| milestones | Marco, trecho de pintura ou medição direta da obra | — | view |
| procurement | Pedido com itens pendentes e saldo separado por unidade | open, late | coord, stock, audit ou cost |
| finance | Gasto líquido por competência, inclusive rateios e estornos | executed, approved, study, committed | cost |
| stock | Variante com movimentos, saldo e cobertura | short, field, overdue, uncounted | stock, adjust, coord, cost, technical ou audit |
| loans | Linha de termo com custódia na data de corte | overdue | stock ou audit |
| power | Ponto elegível e entradas que cruzam o intervalo | complete, undeclared, unplanned, unmetered, conflict | coord, technical ou audit |
| meters | Tipo compatível no instante de maior falta | shortage | coord, stock, technical ou audit |
| prevention | Requisito por frente e prestador ou ausência de matriz | applicable, pending, expired, rejected, warning, approved, undefined | safety |
| office | Revisão atual por data do documento | draft, review, numbering, signature, signed, issued, sent, answered, closed, cancelled, overdue | office ou issue |

O recorte padrão de `finance` é o realizado. A soma de sua última coluna confere com o gasto líquido. A última coluna de `approved` ou `study` soma as referências vigentes até o corte. A de `committed` mostra o que ainda não foi executado. Em `meters`, somar a coluna “Faltam” para conferir o déficit. O total de linhas desse extrato é a quantidade de **tipos**. Em `prevention`, uma linha sem requisito é “Critérios a definir” e permanece separada da contagem aplicável. Em `loans`, avaria é parte da devolução física e não deve ser somada novamente aos recebidos.

Movimentos usam a data efetiva do servidor. A posição de um depósito compartilhado não pertence a um setor exclusivo. Pedidos ainda pendentes no início do período continuam visíveis. Devoluções e entregas posteriores ao corte não alteram o saldo daquele dia. Obras seguem o período de execução da carteira. Critérios documentais usam a vigência de hoje, ofícios a situação atual e pontos a ocupação vigente. Estes três recortes não certificam um estado histórico integral do cadastro.

## Navegação e autorização

O campo `link` contém um caminho interno relativo sem query. Usar `s.href(row.link)` para as fichas de demanda, obra, ofício ou empréstimo. Quando a origem exigir seleção contextual, combinar com as opções abaixo.

| section | Opções quando há link |
| --- | --- |
| stock | `{tipo:'material', id:row.id}` |
| procurement | `{estado:'orders'}` |
| power | `{tipo:'ponto', id:row.id}` |
| meters | `{estado:'meters'}` |

O id identifica a origem real da linha. No pico de medidores é uma entrada incluída naquele grupo. Um lançamento rateado entre obras ou uma exigência de vários prestadores pode repetir o identificador. Para a chave local da interface, combinar id e ordinal de página. Nenhuma exportação autoriza acesso adicional. Retirar uma concessão interrompe a consulta da próxima página.


## Evidência do banco

`node scripts/infraestrutura/report-lines.mjs` exercitou as 28 seções em PostgreSQL 17.6. As RPCs foram chamadas com usuários de teste, sessão anônima e outra organização. Os 22 resumos externos conferiram antes e depois. O teste verifica dados do relatório, contrato de saída, páginas, negativas e reconciliação com os indicadores. A inspeção de arquivos CSV e PDF efetivamente gerados pertence à etapa de interface.

| Caso | Resultado observado |
| --- | --- |
| D04 e F06 | Um protocolo antigo concluído e um novo aberto no intervalo. Uma conclusão geral e zero entre os novos. Dois contatos conciliados, 20 min até a primeira visita, 35 min de impedimento, 80 min totais. |
| D04, O04 e O08 | Quatro datas de corte mantiveram 10, 4, 6 e 0 m pendentes após entregas e devolução. Despesa de demanda sem obra, estorno, orçamento aprovado e saldo aberto conferidos por competência e setor. |
| O03, D01 e D02 | Avanço de 73% e 270 m² pendentes. Obra sem matriz separada de requisito publicado e pendente. Ofício de 02/12 incluído às 03h UTC e excluído do período anterior. |
| E04, O07 e D03 | Um medidor faltante. Dez itens sob termo, oito devolvidos fisicamente, dois deles avariados e dois ainda em custódia. Revogação entre páginas impediu continuar o extrato restrito. |
