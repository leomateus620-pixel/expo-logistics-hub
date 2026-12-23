# Fornecedores da Infraestrutura

A lista mostra empresas e prestadores da edição ativa. A busca reconhece nome e especialidade. Quem tem a concessão de custos também pode pesquisar pelo CNPJ completo, com ou sem formatação. A tecla `/` leva à busca e `Esc` limpa o texto. O termo de pesquisa fica na memória da sessão por até cinco minutos após sair da tela e não entra no endereço compartilhado.

As contagens nos filtros representam fornecedores distintos. Uma mesma empresa pode ter várias frentes, cotações e entregas pendentes, inclusive atrasadas. A lista prioriza o número de atrasos e o prazo pendente mais próximo. O período considera a vigência das frentes e os prazos dos pedidos. A ficha mostra a edição completa e indica essa abrangência quando a lista tem recorte de período ou setor.

## Acesso

| Concessão no contexto | Dados e ações                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `office` ou `safety`  | Identificação, especialidades e frentes atribuídas.                                                                                   |
| `stock` ou `coord`    | Também responsável interno, pedidos, entregas, saldos a receber e devoluções.                                                         |
| `cost`                | Também CNPJ, contato, origem, cotações, documentos de custo e histórico. Pode cadastrar fornecedores e registrar pedidos autorizados. |
| `cost` e `coord`      | Escolha justificada de proposta válida com confirmação. A decisão é interna. Contratação e pagamento ficam fora do fluxo.             |

A consulta `suppliers` usa `directory: true` para o diretório e exige também `id` para a ficha com origem e histórico. Os seletores de outros formulários recebem apenas identificador, nome e especialidade. A origem do cadastro serve como referência e não altera o sistema de origem.

## Cotações e entregas

O comparativo por frente ordena as propostas pelo custo total com frete e usa data de entrega e identificador como desempates antes da paginação. As diferenças de itens, quantidades e unidades entre as propostas da página aparecem em um aviso. A equipe ainda deve conferir escopo, condições, substituições e prazos de cada fornecedor.

O pedido exige a escolha registrada e a associação de cada linha à variante do estoque. A ficha mostra a quantidade líquida recebida, devoluções e saldo por item. **Conferir recebimentos** abre o pedido em Materiais e inventário.

## Verificação local

Execute `node scripts/infraestrutura/experience-vendors.mjs` com o ambiente descrito em `scripts/infraestrutura/browser-db.mjs`, o servidor local da aplicação, Playwright com Chrome e `axe-core` disponível para o Node. O teste exige PostgreSQL local em socket privado e cria dados fictícios em uma base isolada. Ele grava as capturas e `vendors.json` no diretório indicado por `INFRA_EVIDENCE`.

O roteiro verifica cadastro e retomada de rascunho, clique repetido, navegação por teclado, filtros, ocorrência, registro e escolha de cotação, pedido, retorno de Materiais, paginação com empates e restrições de acesso. As larguras móveis são emuladas em Chrome. A suíte `scripts/infraestrutura/stock-orders.mjs` cobre o recebimento parcial, repetição e devolução no estoque.
