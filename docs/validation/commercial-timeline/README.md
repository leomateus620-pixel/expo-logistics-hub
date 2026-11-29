# Linha do tempo comercial da Fenasoja 2028

O replay abre pausado no mapa interno. Uma leitura de `commercial_map_timeline(project_id)` fornece o instante de corte, as movimentações, os estados observados, as versões da planta e o estoque do mesmo snapshot PostgreSQL. Avançar, voltar, escolher empresa e reproduzir usam esse conjunto em memória. Fechar a leitura descarta a sessão.

## Origem de cada fato

| Fato | Fonte e regra |
| --- | --- |
| Projeto e permissão | O UUID da revisão cadastral oficial de 2028 delimita a edição. A RPC exige sessão e vínculo ativo na organização desse projeto. A regra acompanha a rota interna: administrador, gestor, operador sem restrição de escopo ou capability explícita `map.view`/`full_access`. A comissão com acesso apenas a um segmento não recebe o conjunto. |
| Recorte | O vínculo do lote com a entidade e sua ascendência resolve o segmento persistido. São elegíveis os três segmentos externos ativos, com unidade por metro quadrado, classificação `SELLABLE_LOT` e sem pavilhão, cobertura, metadados de módulo interno ou papel em pacote. Segmentos ausentes, cadeias quebradas e ciclos não entram. A classificação é a do cadastro persistido do recorte. |
| Registro e Dia 1 | O registro de lote em `LOT_SALE_OPEN` ou `LOT_SOLD` deve coincidir com a gravação transacional de `lot_sales` e referenciar a venda ou o pedido correto. Uma inclusão identificada por `LOT_SALE_ITEM_ADDED` data a entrada do lote na venda. Na ausência de log, a gravação simultânea do pedido efetivado, item original e venda vinculada comprova o registro. Nesse caso, a cor depende de uma observação de estoque independente. O menor instante comprovado entre os lotes do recorte define o Dia 1. |
| Venda em aberto | `LOT_SALE_OPEN` registra a abertura amarela. Um registro legado diretamente em `SOLD` conserva o estoque azul que o sistema registrou na época. Esse registro tem rótulo próprio e não comprova assinatura. |
| Assinatura de item | `signed_at` com `LOT_SALE_CONFIRMED` para o mesmo item e instante, ou com evidência do ciclo original em `commercial_signature_completions`. Um item posteriormente cancelado conserva a assinatura anterior quando há evidência. |
| Venda concluída | O marco único é `commercial_signature_completions.completed_at`, ciclo 1. `item_ids` determina os lotes originais abrangidos que pertencem ao recorte. A contagem usa pedidos distintos em todos os três setores. O painel informa separadamente quantos lotes foram assinados naquele dia. Uma assinatura parcial, um PDF anexado e um pagamento não geram esse marco. |
| Revisão e cancelamento | A adição por revisão usa o status herdado gravado pela RPC. A reversão da venda vinculada fornece `reverted_at` para o movimento de cancelamento. O estado físico posterior vem da trilha do lote, inclusive na retirada por revisão. Uma revenda preserva as duas identidades de venda. |
| Empresa | O agrupamento usa o `exhibitor_id` vinculado ao pedido na contratação. O nome vem do pedido e é recomposto com o estado anterior da primeira correção posterior em `SALE_EXHIBITOR_EDITED`. Correções simultâneas ambíguas omitem o nome. Sem vínculo cadastral, cada pedido ou venda avulsa tem uma chave própria de empresa não identificada. Apenas IDs, nome de exibição e movimento atravessam a RPC. |
| Cor do lote | `lot_status_history.changed_at/new_status`, registros auditados e assinatura comprovada. `SPACE_CEDED` observa uma cessão, que recebe cor e legenda próprias e fica fora das métricas de venda. Escritas simultâneas incompatíveis ficam indeterminadas. A assinatura vinculada à mesma abertura comprova o azul final. |
| Polígono | `map_geometry_versions` guarda a forma anterior e `superseded_at`. A versão seguinte começa na substituição da anterior. A primeira versão começa na criação da geometria. Sem a predecessora, uma forma atual só vale a partir de sua última observação. Os intervalos respeitam o nascimento e o arquivamento do lote. Se não houver exatamente uma forma válida, o painel conta a lacuna e o mapa omite o polígono. Lotes arquivados conservam o próprio UUID, inclusive em reparcelamentos. |

O relógio civil é o de São Paulo. O quadro **Início** corresponde ao fechamento do dia anterior ao Dia 1. Cada dia seguinte usa o último estado observado até seu fechamento. **Hoje** usa o instante retornado pela consulta. O parque construído segue como referência de navegação da cena existente. Somente a camada dos lotes apresenta a planta e as cores históricas. A reprodução não anima etapas intermediárias dentro de um dia.

## Cobertura e reconciliação

A listagem atual da Dashboard agrupa pedidos e registros avulsos. Ela reconcilia a situação vigente, mas perde informação necessária à reprodução quando um item sai do pedido ou recebe assinatura em outra data. No replay, a auditoria, o vínculo item–venda e o marco de conclusão têm funções distintas.

Em **Hoje**, o estoque exibido vem de `commercial_lots` ativo, com a cessão identificada por `cession_id`. A consulta compara as vendas ativas, seus itens e o estado do pedido com esse estoque. O painel compara também o último estado histórico de cada lote com o vigente. Indica quantos lotes divergem e quantos não permitem comparação. Uma lacuna não gera uma venda para equilibrar o total.

A cobertura é calculada para o snapshot aberto. Há contadores para registros sem data comprovada, itens sem marco de conclusão, lotes sem cor histórica e lotes sem forma válida. As marcas de assinatura parcial não pressupõem que o pedido já tenha sido concluído. Uma correção direta que deixou de produzir qualquer trilha pode ser indetectável até a próxima observação.

O ensaio em PostgreSQL local confirmou abertura, assinaturas em dois dias, conclusão única de pedido multissetor com quatro lotes, nome anterior a uma correção, cessão, legado sem abertura datável, versões da planta e divergência no estoque de Hoje. Os dados das capturas são sintéticos. A primeira data real, a quantidade real de registros cobertos e as divergências do projeto publicado não foram medidas. Nenhuma migração foi aplicada remotamente.

Para ampliar a cobertura futura, registrar na mesma transação de cada alteração um evento imutável com pedido, item, lote, expositor, nome de exibição da época, setor, versão da planta, estado anterior/posterior, instante do banco e sequência. Persistir um marco explícito para cada regra aprovada de conclusão de pedidos revisados. Essa proposta é prospectiva e dispensa preenchimento retroativo.

## Validação visual local

A página de teste usa a rota interna, seu cabeçalho, controles de órbita e canvas reais. Alimenta a leitura com o cadastro geométrico de referência e um histórico sintético. As requisições de backend são interceptadas localmente. As imagens registram duas vendas concluídas e cinco lotes no Dia 10, com quatro deles no cartão de Campo do Sul.

| Momento | Desktop · 1440 × 900 | Celular · 390 × 844 |
| --- | --- | --- |
| Abertura pausada | [Captura](desktop-abertura.jpg) | [Captura](mobile-abertura.jpg) |
| Dia 10 após pausa e exploração manual | [Captura](desktop-dia-10.jpg) | [Captura](mobile-dia-10.jpg) |
| Empresa selecionada e quatro lotes realçados | [Captura](desktop-empresa.jpg) | [Captura](mobile-empresa.jpg) |
| Retomada até Hoje com câmera fixa | [Captura](desktop-hoje.jpg) | [Captura](mobile-hoje.jpg) |

[Vídeo da interação no desktop](desktop.webm)

## Resultado dos testes

| Verificação local | Resultado |
| --- | --- |
| TypeScript e build de produção | Ambos passaram. |
| Replay, qualidade do canvas e mapa público | 64 testes passaram em sete arquivos. A página pública recebeu a política pública, sem controle ou sessão de replay. |
| RPC em PostgreSQL descartável | O banco negou a consulta para acesso anônimo, usuário sem vínculo, comissão restrita, edição incorreta e vínculo inativo. O usuário com acesso ao mapa recebeu a projeção esperada. |
| Chrome em desktop e celular | A pausa interrompeu o voo e manteve o Dia 10. A exploração manual, seleção dos quatro lotes, câmera fixa e retomada até Hoje passaram nos dois tamanhos. A saída preservou o canvas e restaurou a pose. Um ensaio adicional verificou movimento reduzido, arraste nos dois sentidos, retorno à lista e carrinho vazio após o replay aberto pelo modo Vendas. |
| Suíte completa | Na base `d5f51eb1`, 4.556 passaram e 87 falharam. Com o replay, 4.564 passaram e os mesmos 87 falharam. A comparação foi feita pelo arquivo e nome de cada teste. |

As regras podem ser conferidas na [RPC de leitura](../../../supabase/migrations/20261128130000_commercial_timeline.sql), no [registro de conclusões](../../../supabase/migrations/20261021223000_commercial_sales_analytics.sql), nas [RPCs de venda e revisão](../../../supabase/migrations/20261111190000_commercial_gastronomy.sql) e na [listagem de pedidos da Dashboard](../../../src/features/commercial-map/dashboard/salesOrders/salesOrdersService.ts).

## Repetição local

Usar as dependências normais do projeto. Os ensaios auxiliares usam Playwright com Chrome e PostgreSQL em memória via PGlite. Podem ser instalados em um diretório temporário.

```sh
qa_tools="$(mktemp -d)"
npm install --prefix "$qa_tools" playwright @electric-sql/pglite
export NODE_PATH="$qa_tools/node_modules"
node scripts/commercial-timeline/database-test.cjs
npm test -- --run src/test/commercialTimeline.test.ts src/test/commercialTimelineControls.test.tsx
```

Para o ensaio de navegador, iniciar o Vite em um terminal e executar o teste em outro que tenha o mesmo `NODE_PATH`.

```sh
VITE_SUPABASE_URL=http://127.0.0.1:54329 VITE_SUPABASE_PUBLISHABLE_KEY=fixture \
  npm run dev -- --host 127.0.0.1 --port 4287 --strictPort --mode timeline-qa
```

```sh
node scripts/commercial-timeline/visual-test.cjs
```
