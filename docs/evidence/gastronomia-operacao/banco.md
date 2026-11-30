# Banco e acesso da Gastronomia 2028

Consulta de 30/11/2026 pelo conector Lovable da conta Fenasoja. O projeto conectado a `leomateus620-pixel/expo-logistics-hub` usa o banco configurado no portal. As migrações foram aplicadas em ordem pela operação direta `query_database`. Cada transação aplicou o SQL e gravou o arquivo integral no histórico oficial `supabase_migrations.schema_migrations`. A reaplicação do mesmo arquivo confere seu conteúdo. Uma divergência impede a execução.

## Conferência do histórico

Os hashes abaixo foram calculados localmente sobre os arquivos em `supabase/migrations/` e comparados ao SHA-256 dos bytes UTF-8 de `statements[1]` em produção. Conferimos as 14 versões. O histórico tem exatamente um elemento em `statements` para cada uma.

| Versão | Alteração | SHA-256 local e de produção |
| --- | --- | --- |
| 20261130100000 | Edição, escopo de acesso, catálogo e vínculos | `00170e74a6ca12451843e74e468aecdebb1d8490c4fac5f6d558f081939abd09` |
| 20261130110000 | Vales, energia e acertos versionados | `65a64ca8ed87752c581a44a3488303c353fe9c8a51a9854231d5b1247dae9705` |
| 20261130120000 | Apresentações e distribuição física de bebidas | `a20dbd94b4fd0acbbc81163e9376125928f2184df1259f37392f698870ce323c` |
| 20261130130000 | Concessões às quatro contas institucionais | `135f5367602666e7dc2d144428a82647ab8c65691b87f4e777410c8bebbaa4b5` |
| 20261130140000 | Paginação com corte estável e apuração parcial | `1da1134d107b723490b0d6ccc1df05228c9b780dd0afb20926311df348369ced` |
| 20261130141000 | Histórico operacional e projeção comercial por ponto | `56203007e1ed6f2ee0a962e965dbad470d2ad2344f6abd4e6bbd13532e1bf2b3` |
| 20261130142000 | Troca de medidor e memória dos dois registros | `29b414110199dfa26b847f726c9b56ea6f27a3a12a82aa7e357305ecd8070f25` |
| 20261130143000 | Cobertura entre dias e dedução no dia de contabilização | `84343410354adbd690832df8446d45caab3e90b776b5464818bd96b1718864ca` |
| 20261130144000 | Atribuição à comissão no cadastro institucional de integrantes | `bf75340b3d4d31b0476adc9af9b86531aa85ae192e8947e607c33eabb39457ce` |
| 20261130145000 | Serialização do cadastro e vínculo de fornecedor por projeto | `3f8df195a39879725dbf2b23bbb85bec5580d0a4890852ed458341f0ba370a9c` |
| 20261130150000 | Recorte aéreo e geometria dos pontos de alimentação | `05a3ea751e1c367af29f08770c10641df7b263829370e9c412d98fe5ed18b4cf` |
| 20261130151000 | Revisão transacional e atualização do mapa aéreo | `fb22cd426a0854edcfa582aab7fe439043cf7b2f855d00996518ccd9b3a7befd` |
| 20261130152000 | Malhas exteriores da maquete e atualização de geometria ou altura | `2e1a86b0c5f927992c3483b20d3d0f5fe5563d23c9e2e5e1f22475a62128f4e6` |
| 20261130153000 | Geometria de lotes e quadras para o terreno e a vegetação oficiais | `199e3e9cfe09bdf85cb13d341207d44ffaf4e0487e56f6ae97c53e6f3dbb568f` |

## O que a equipe encontra na primeira abertura

| Base comercial vigente | Quantidade |
| --- | ---: |
| Estruturas com pontos de alimentação | 13 |
| Pontos no catálogo | 32 |
| Pontos disponíveis | 21 |
| Pontos cobertos por itens assinados | 10 |
| Desses, componentes de conjunto com preço no item principal | 3 |
| Ponto com venda em aberto aguardando assinatura | 1 |
| Pedidos vigentes relacionados | 9 |
| Itens comerciais distintos | 9 |
| Itens assinados / aguardando assinatura | 8 / 1 |
| Operadores comerciais distintos comprovados | 8 |
| Contratos ativos com arquivo na versão vigente | 6 |
| Arquivos por lote / arquivos de pedido com espaços vinculados | 5 / 1 |

A contagem de arquivos verifica a versão ativa de `lot_contract_versions`. Para o escopo de lote, confere o lote e a venda vigente. Para o escopo de pedido, confere o pedido e cada cobertura vigente em `lot_contract_lots`. Um arquivo de pedido pode comprovar vários pontos. Os componentes do conjunto também entram na lista de locais. Seu valor contratado aparece no item comercial que tem preço atribuído.

O catálogo institucional ativo da organização traz 27 comissões, oito assessorias e um conselho. Na consulta, a edição ainda estava sem calendário operacional, tarifas de vales ou energia, fornecedores complementares cadastrados pela Gastronomia, vínculos operacionais manuais, destinos de suprimento, bebidas ou apresentações de expedição. A equipe deve definir as datas oficiais, os valores e vigências do ressarcimento e da eventual coparticipação, a tarifa de energia e as apresentações usadas na distribuição. Confirme o operador de cada ponto antes do primeiro lançamento. O diário financeiro e a distribuição continham zero movimentos da nova edição.

## Identidades e permissões

As quatro contas foram verificadas por ID contra o diretório autenticado, a organização e sua associação ativa. O resultado da consulta de `user_capabilities` foi `gastronomia_access` nas quatro contas.

| Conta no diretório | Perfil existente | Vínculo ativo em Equipe da Gastronomia |
| --- | --- | --- |
| Djeison Drey | Administrador | Ausente |
| Fabiano Soltis | Administrador | Ausente |
| Leonardo Mateus Stroschein | Administrador | Ausente |
| Rodrigo Calixto | Leitura | Presente |

O diretório tem outro Fabiano Soltis ativo, de perfil leitura. O registro dessa conta continuou sem a concessão explícita. A versão de acessos grava somente a capability por conta e organização.

Na Equipe institucional, a identidade vem de `commission_people.user_id` e a ligação ativa passa por `commission_responsibles.person_id` e pela unidade oficial. O cadastro de integrantes da organização também usa `org_members.commission_id` para atribuir uma comissão. Em produção há quatro contas ativas nessa segunda associação à Gastronomia. Rodrigo também tem vínculo na Equipe e concessão explícita. As outras três tinham somente a atribuição no cadastro da organização. Após a migração de pertencimento, verificamos cada uma separadamente em transação revertida com o papel autenticado. Cada conta leu um projeto, o diário financeiro e o catálogo de bebidas, e passou pela autorização de exportação. A página do portal e a rota consultam essa mesma decisão de acesso no banco.

## Verificações em produção

- A inspeção de `information_schema`, `pg_class`, `pg_index`, `pg_constraint` e `pg_policy` encontrou 17 tabelas do módulo, 166 colunas, 36 chaves estrangeiras, 58 restrições CHECK e 42 índices. Todos os índices estavam válidos e as restrições validadas.
- Cada uma das 17 tabelas tinha RLS habilitada e política SELECT condicionada ao projeto acessível. O papel de aplicação tinha SELECT e não tinha INSERT, UPDATE, DELETE ou TRUNCATE diretos. Mutações e auditoria passam pelas RPCs que validam escopo, identidade e operação. O autor vem da sessão no servidor.
- As visões `gastro_fin_journal` e `gastro_private.points` têm `security_invoker=true`. O cliente não tem USAGE no esquema privado. As RPCs públicas do módulo permitem execução ao papel autenticado e negam execução anônima. As funções internas só podem ser chamadas pelos caminhos de servidor autorizados. O helper compartilhado de acesso ao segmento do mapa retornou falso na consulta anônima.
- Pelo conector, as quatro contas foram testadas em transações `BEGIN READ ONLY` com `SET LOCAL ROLE authenticated`, a identidade da conta nos claims de aplicação e `ROLLBACK`. Cada uma leu um projeto, 32 pontos, as 36 unidades institucionais e o catálogo de bebidas. Cada conta passou pela mesma autorização que antecede o download de PDF.
- A tabela `gastro_map_revisions` integra a publicação `supabase_realtime`, tem RLS de leitura por projeto e não concede escrita ao cliente nem leitura anônima. Os cinco gatilhos que sinalizam uma nova revisão estavam ativos em `commercial_lots`, `map_calibrations`, `map_entities`, `map_entity_geometries` e `map_segments`. A emissão de uma revisão real depende de alteração no mapa. A auditoria de produção foi de leitura.
- A RPC `gastro_map_scene` retornou 392 entidades cartográficas sob a identidade de um integrante. São 94 estruturas e superfícies exteriores, incluindo 12 pavilhões, 21 quadras e 277 polígonos de terreno de lotes. As 13 estruturas de referência dos 32 pontos de alimentação estavam presentes. No confronto em SQL com o contexto cartográfico do próprio Mapa Comercial, todas as 391 geometrias externas ao segmento coincidiram, inclusive coordenadas, rotação, elevação e versão. A estrutura adicional pertence à Gastronomia. As parcelas chegam com nome cartográfico neutro. O resultado continha zero registros de venda, preço, comprador, situação comercial, módulo interno ou ficha de ponto. A conta sem vínculo recebeu 42501 e o papel anônimo continuou sem EXECUTE. Dois gatilhos adicionais em entidades e geometrias atualizam a revisão em mudanças físicas, inclusive quando muda a altura de uma fachada ou o contorno de um terreno.
- A projeção do mapa aéreo retornou os 32 pontos a uma das três contas de integrante. Confirmamos a ausência de privilégio anônimo de execução. A chamada por uma conta ativa sem vínculo ou concessão falhou com SQLSTATE 42501.
- Para uma conta ativa da organização sem vínculo ou concessão, a consulta direta da tabela de projetos retornou zero linhas. O contexto retornou vazio. Catálogo comercial, página financeira, catálogo de bebidas e autorização de exportação retornaram SQLSTATE 42501. O papel anônimo ficou sem leitura do projeto e sem execução do relatório.

A Agenda institucional tem suas próprias políticas de visibilidade. Conferimos no catálogo PostgreSQL as duas chaves de organização que ligam evento, participação e comissão. Para cada uma das três contas cuja única atribuição da Gastronomia está no cadastro de integrantes, a consulta leve retornou um evento futuro visível. A consulta privilegiada contou dois. O card usa a identidade da sessão, seleciona somente o resumo de cada evento e limita a busca a três registros com horário atual e três com horário legado. Exibe os três primeiros ordenados por data e hora até 31/12/2028. A Agenda não armazena um identificador de edição nos eventos. A consulta inclui reuniões preparatórias a partir do dia corrente na organização e unidade selecionadas.

Essas transações exercitam as políticas instaladas sob o papel da aplicação. Login com senha, emissão de JWT pelo provedor, navegação real com as contas dos quatro titulares e troca de conta em dois dispositivos continuam dependendo de sessões institucionais disponíveis. Os PDFs são gerados sob demanda após validar o usuário e o projeto novamente. Nenhum demonstrativo é colocado em armazenamento público.

## Verificações isoladas

Em PostgreSQL nativo 17.12, um integrante ativo gravou movimentos. Um administrador de outra organização não leu o escopo. Após desativar o vínculo da Equipe do integrante sem outra concessão, o mesmo usuário perdeu acesso ao diário com dados, ao histórico de bebidas e ao segmento comercial. As sete chamadas verificadas para leitura, cadastro, movimentação e exportação falharam com SQLSTATE 42501. Uma concessão independente permitiu acessar novamente o mesmo histórico. O teste também comprovou acesso ao atribuir a unidade pelo cadastro de integrantes, perda de acesso ao retirar essa atribuição e recusa de tentativa de se atribuir à Gastronomia pela própria conta.

Em duas conexões simultâneas, a primeira devolução de sete vales de uma entrega de dez foi confirmada e a segunda foi recusada por saldo. A repetição da mesma chave em duas conexões retornou o mesmo lote. O teste nativo inicializa um cluster PostgreSQL temporário em socket Unix, usa dados sintéticos e encerra o cluster ao terminar. Nesse mesmo PostgreSQL 17.12, executamos as suítes completas de apuração financeira e distribuição de bebidas em dois bancos descartáveis. Ambas passaram, incluindo crédito congelado, cobertura multidiária com dedução única, fechamento por versão, retorno físico e arredondamento de custos.

| Evidência reproduzível | Verificação |
| --- | --- |
| `scripts/gastronomia-operacao/finance-concurrency-qa.mjs` | Concorrência, idempotência, acesso por vínculo ativo, administração de outra organização e revogação |
| `scripts/gastronomy/finance-operations-qa.mjs` | Tarifas históricas, prestação sem comissão, conciliação tardia, saldo, versões, isenção, troca de medidor e paginação |
| `scripts/gastronomia-operacao/map-scene-qa.mjs` | Maquete com extrusão, polígonos de terreno e quadras autorizados, exclusão de dados privados, revisão transacional e alteração de altura |
| `scripts/gastronomia-operacao/terrain-context-qa.ts` | Árvores e máscaras físicas selecionadas pelas funções do Mapa Comercial sob o mesmo corte de geometria |
| `scripts/gastronomia-operacao/agenda-browser-qa.cjs` | Próximos eventos, horário legado, links, estados de consulta e recuperação com registros sintéticos |
| `scripts/gastronomia-operacao/finance-retry-qa.cjs` | Recuperação após rejeição e perda da resposta após commit, com a mesma chave e um único lançamento |
| `scripts/gastronomia-operacao/finance-browser-qa.cjs` | Entrega de 10, devolução de 2, prestação de 8, energia e PDF da versão fechada |
| `scripts/gastronomy/beverage-operation-qa.mjs` | Entrega multibebidas, retorno limitado à saída, unidades separadas e custo congelado |

## Fontes do modelo 3D

O Mapa Comercial monta as estruturas exteriores com Three.js a partir dos identificadores públicos, polígonos, elevação, extrusão e rotação vigentes. Os componentes do próprio portal definem a arquitetura dos pavilhões e os materiais. A RPC compartilha a geometria no formato `MapEntity` e seleciona na origem as entidades físicas úteis à maquete. A projeção permite apenas quatro metadados de apresentação. São o código de quadra, a identificação cartográfica da Exporural, o modo de desenho em contorno e o modelo de caminhão de chope. O carregamento de arquivos continua pelos controles e caminhos institucionais existentes.

A conferência do terreno rodou o seletor `selectCommercialTreesForScene` do mapa sobre o snapshot da RPC obtido com a conta de um integrante. A primeira projeção, com 94 elementos, ativava 188 das árvores registradas na referência. A projeção corrigida ativou as 275 árvores visíveis do inventário, com as coordenadas originais. A aplicação das regras oficiais de acesso, estacionamento traseiro, via Ubiretama e folga da Arena resultou em 274 árvores dessa camada. A vegetação adicional do entorno residencial e territorial é desenhada em camadas próprias. A função de superfícies de exclusão recuperou 277 polígonos de lote para impedir que o paisagismo ocupe as superfícies cartográficas desses espaços. A calibração do parque consultada no mesmo ensaio estava validada, com rotação de 0°, escalas unitárias e deslocamentos nulos.

Verificamos o arquivo arquitetônico da Sede B12 na árvore do portal e na origem de produção. A requisição retornou HTTP 200 com `model/gltf+json`. O glTF 2.0 contém 39 malhas, 41 nós e 24 materiais. O arquivo de 89.688 bytes coincidiu por SHA-256 com a cópia local. A verificação de disponibilidade do ativo é independente da seleção de materiais e do nível de detalhe que cada vista aplica. [Modelo da Sede na origem do portal](https://fenasojagestao.com/maps/headquarters-b12/refined.gltf)
