# Distribuição física de bebidas

A rota é `/comissoes/gastronomia/distribuicao-bebidas`. O teste usou Chrome com a barra lateral institucional, o componente do menu e as funções SQL da migração `20261130120000_gastronomia_bebidas` em PostgreSQL isolado. Os registros identificam explicitamente o cenário de validação.

| Ação no dia 02/05/2028 | Resultado observado |
|---|---|
| Abrir Registrar entrega no card do auditório | Dia e destino preenchidos. Um formulário aceita duas apresentações. |
| Registrar 2 fardos de 12 águas e 1 barril de 20 L de chope | A prévia mostrou 24 un e 20 L. O salvamento atualizou o painel, devolveu o foco e permitiu consultar os itens, a expedição, o recebedor e o autor. |
| Atualizar o navegador e registrar outra entrega igual | O histórico reteve as duas saídas. O painel mostrou 48 un e 40 L. A opção Salvar e lançar outro manteve o destino e reiniciou os itens. |
| Abrir a entrega original e registrar retorno de 1 fardo de água | O período passou a 36 un e 40 L. O demonstrativo discrimina 48 unidades expedidas, 12 devolvidas e 2 barris expedidos. |
| Emitir PDF do dia | A extração confirmou 36 un e 40 L, data, responsável, origem, distribuição por destino, ranking e totais diários. Duas páginas renderizadas com cabeçalho e totais legíveis. |

[Histórico no desktop, 1440 × 960](bebidas-desktop-1440.png) · [Entrega multibebidas no celular, 360 × 800](bebidas-celular-360.png). [PDF do dia emitido no teste](bebidas-demonstrativo-sintetico.pdf). O teste também verificou a largura de 768 px. A página e o formulário não apresentaram rolagem horizontal nas três larguras.

Os testes de banco verificam chave de repetição, dois envios distintos com quantidades iguais, atomicidade quando a segunda linha é inválida, saldo disponível de retorno, arredondamento do custo por linha, data da edição, autor, leitura com escopo e bloqueio de escrita direta. Os testes de domínio verificam empates, separação de unidades e litros, custo conhecido de zero, ausência de movimentos e filtros aplicados ao relatório.

A planilha de abastecimento de 2026 distingue destinos no parque, bebidas por dia e referências de notas fiscais. As apresentações de 2028 devem ser cadastradas com conteúdo por embalagem. O custo é opcional e identifica sua base por embalagem ou por unidade de conteúdo. A consulta ao esquema do portal encontrou o estoque da Soja Store em outro módulo e nenhuma integração oficial de estoque físico da Gastronomia.

Os testes usam `scripts/gastronomy/beverage-operation-qa.mjs`, `scripts/gastronomia-operacao/beverage-browser-qa.cjs` e `src/features/gastronomia/beverage.test.ts`. O primeiro cria PostgreSQL em memória com PGlite. O segundo requer o servidor de validação integrado em 127.0.0.1:4188 com uma base sintética nova. O terceiro usa Vitest.
