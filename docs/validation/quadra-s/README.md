# Cessões da quadra S · Exporural 2028

A edição comercial 2028 utiliza a referência cadastral de 2026 do projeto `0538d132-34dd-4347-a33c-526edac7339c`. A leitura do Lovable em Fenasoja Log confirmou o Supabase `btfaumhroqtqzxomqorx`. A base de código foi `d527610f`.

## Retificação da quadra S na 0058

| Operação mantida | Beneficiário | Composição vigente | Área |
| --- | --- | --- | ---: |
| `e02f21cc-345d-4882-8dd2-a916b937ab64` | Emater Ascar | S25, S26 e V01 a V05 | 1.854,96 m² |
| `0fe4d599-fd7b-47af-95b7-1254cf675fae` | UNIJUI CAMPUS SANTA ROSA | S28 | 450,00 m² |
| `805b6580-d024-4e61-b6cd-d24f3a987bbd` | AENORGS | S21 a S23 | 1.350,00 m² |
| `454792cf-b668-4fb2-9b57-0324ce60f2af` | SETREM | S27 | 450,00 m² |

A [migração Drizzle 0058](../../../drizzle/migrations/0058_exporural_retifica_s25_s28.sql) tem o mesmo conteúdo do [espelho para PostgreSQL](../../../supabase/migrations/20261220001500_exporural_retifica_s25_s28.sql), que explicita a transação. A aplicação oficial é feita uma única vez pelo Lovable.

O S28 corresponde ao lote `226574ba-b528-41b2-b2f0-3569d4ea1d15` e à entidade `07d928a6-8db4-426b-9ee7-7e24d95bee46`. A consulta anterior encontrou o lote disponível, sem ajuste individual, venda, item, contrato, reserva ou negociação. A área é de 450,00 m². A cessão registra R$ 0,00 e preserva os preços de R$ 6.300,00 e R$ 6.930,00. O S25 continua excluído do estoque durante toda a transferência. O S26 é apenas controle de leitura.

O ensaio isolado da 0058 verifica conflitos de contrato nas duas operações, venda anterior, concorrência, reversão e reexecução. O teste confere também os vínculos exibidos pela RPC de detalhe, os dois eventos de transferência, a rejeição do carrinho antigo, a proteção contra edição direta e a preservação das outras linhas. A finalidade atual da AENORGS, da SETREM e da UNIJUÍ usa a grafia Exporural. Os eventos históricos mantêm a redação original.

## Conferência após o lançamento da 0058

O Lovable aplicou a 0058 no banco conectado ao projeto Fenasoja Log em 19/12/2026. A linha 60 do journal tem `created_at = 1797725721461` e SHA-256 `eb8b65da81c49d2af9a45c976e77958bd8b94f608e88903ed5280cbfc423a364`, igual ao [arquivo gravado pelo Lovable no GitHub](https://github.com/leomateus620-pixel/expo-logistics-hub/commit/69c297fceb3538582b4f64c562d03bf087ac96c5). A função de proteção voltou à definição anterior. A auditoria ganhou três correções de grafia, o registro de S28 e a devolução de S25. A comparação das linhas dos demais lotes do projeto e das geometrias dos dois destinos não apontou alterações.

A [consulta de conciliação](../../../scripts/cessions/quadra-s-reconcile.sql) mede o impacto adicional da 0058 nos três recortes. A perda de potencial corresponde exclusivamente ao S28. As 57 pendências de preço da segunda etapa são externas à correção e persistem nos dois retratos.

| Indicador | Parque | Exporural | Quadra S |
| --- | ---: | ---: | ---: |
| Inventário físico | 1.509 → 1.509 | 108 → 108 | 35 → 35 |
| Área física (m²) | 83.887,44 → 83.887,44 | 46.126,64 → 46.126,64 | 16.113,47 → 16.113,47 |
| Operações com lotes no recorte | 7 → 7 | 7 → 7 | 6 → 6 |
| Espaços cedidos | 19 → 20 | 14 → 15 | 10 → 11 |
| Comercializáveis | 1.490 → 1.489 | 94 → 93 | 25 → 24 |
| Área comercializável (m²) | 76.586,65 → 76.136,65 | 39.780,81 → 39.330,81 | 11.651,64 → 11.201,64 |
| Disponíveis | 406 → 405 | 42 → 41 | 17 → 16 |
| Área disponível (m²) | 33.391,23 → 32.941,23 | 17.832,06 → 17.382,06 | 7.709,00 → 7.259,00 |
| Potencial da Renovação (R$) | 5.332.057,28 → 5.325.757,28 | 793.914,77 → 787.614,77 | 163.122,96 → 156.822,96 |
| Potencial da 2ª etapa (R$) | 5.316.535,05 → 5.309.605,05 | 826.069,66 → 819.139,66 | 173.915,55 → 166.985,55 |
| Disponível na Renovação (R$) | 1.812.730,90 → 1.806.430,90 | 322.119,20 → 315.819,20 | 107.926,00 → 101.626,00 |
| Disponível na 2ª etapa (R$) | 1.797.208,67 → 1.790.278,67 | 354.274,09 → 347.344,09 | 118.718,59 → 111.788,59 |
| Vendidos | 1.005 → 1.005 | 45 → 45 | 5 → 5 |
| Vendas em andamento por lote | 79 → 79 | 7 → 7 | 3 → 3 |
| Vendas confirmadas (R$) | 3.212.187,99 → 3.212.187,99 | 409.143,07 → 409.143,07 | 32.904,62 → 32.904,62 |
| Em andamento (R$) | 307.138,39 → 307.138,39 | 62.652,50 → 62.652,50 | 22.292,34 → 22.292,34 |
| Progresso por quantidade (%) | 72,75 → 72,80 | 55,32 → 55,91 | 32,00 → 33,33 |
| Progresso por área (%) | 56,40 → 56,73 | 55,17 → 55,81 | 33,84 → 35,20 |
| Progresso por valor da Renovação (%) | 66,00 → 66,08 | 59,43 → 59,90 | 33,84 → 35,20 |
| Progresso por valor da 2ª etapa (%) | 66,20 → 66,28 | 57,11 → 57,60 | 31,74 → 33,05 |

Foram preservados os 271 pedidos, as 4.343 parcelas, os R$ 3.601.405,47 pendentes e as 257 versões de instrumentos. As sete cessões totalizam R$ 0,00 e aguardam anexo.

Em produção, a [Dashboard Comercial](https://fenasojagestao.com/mapa-comercial?painel=dashboard) autenticada confirmou as duas etapas, o recorte da Exporural e a lista com 7 operações e 20 lotes. O contrato da Emater ofereceu sete localizações. O histórico conservou a ida e a volta do S25. O da UNIJUÍ ofereceu somente o S28. Os atalhos abriram as fichas do S25 e S28 no [mapa](https://fenasojagestao.com/mapa-comercial) com beneficiários, preços originais e cessão zerada. A ficha do S28 foi conferida também em janela móvel emulada. Na [lista pública](https://mapafenasoja.com/parque-completo?area=exporural&vista=lista), o S28 apareceu cedido, o S29 disponível e a ficha pública do S28 não exibiu preço, contrato ou ação interna. Não foram feitas vendas ou cessões de teste na Gestão publicada.

## Histórico da 0057 antes da retificação

| Lote | UUID do lote | UUID da entidade | Situação anterior | Destino | Renovação / 2ª etapa originais (R$) |
| --- | --- | --- | --- | --- | --- |
| Q-S-21 | `7e73fba0-6ae1-474a-8813-8c95a9a97226` | `81e03fc0-99c0-418a-844f-364327444ba8` | Disponível | AENORGS | 6300 / 6930 |
| Q-S-22 | `f02bfbfe-990b-443f-b88f-377f34c81976` | `bc83f8bb-6428-407c-bde9-d11dbb832672` | Disponível | AENORGS | 6300 / 6930 |
| Q-S-23 | `fb2fb1ad-8505-4a80-9b4a-157e6938887b` | `4b2598ce-5a16-4ef3-80c7-452accd44010` | Disponível | AENORGS | 6300 / 6930 |
| Q-S-24 | `a5cb70d7-953e-47e8-b11c-e4903bd4aa1c` | `856e21f2-e7b7-4118-85b3-5d47be47a6db` | Fenasoja | Controle do QG | 0 / 0 |
| Q-S-25 | `a6ec0be5-593e-406f-a2ef-0fda8c3448f2` | `f90a686a-ed3b-4ca2-b3ca-cc1656488d2c` | Emater Ascar | UNIJUI CAMPUS SANTA ROSA | 6300 / 6930 |
| Q-S-26 | `a39b8f10-a566-484b-a563-7dc66a2b2429` | `e8a68dde-1d1e-4b6e-a472-a18006f5c721` | Emater Ascar | Controle da Emater | 6300 / 6930 |
| Q-S-27 | `e0b1f174-92bb-4184-b418-863139685f7a` | `913eacb9-f2bf-42f8-bb8d-18c644219dc1` | Disponível | SETREM | 6300 / 6930 |

Os sete registros têm 450 m² cada, um polígono vigente e pai QUADRA-S no segmento ativo exporural. Não havia venda, item de pedido, pagamento, reserva, negociação, pacote ou documento conflitante. S24 tem ajuste individual para zero nas duas etapas sobre a tabela de R$ 6.300,00 e R$ 6.930,00. Os cinco destinos e S26 não tinham ajustes. S25 e S26 já estavam excluídos, com seus preços congelados. Os outros quatro destinos contribuíam individualmente com 450 m² e o valor integral nas duas etapas.

A pesquisa pelo nome normalizado identificou o cadastro da FIDENE com nome fantasia UNIJUI CAMPUS SANTA ROSA. AENORGS e SETREM são vínculos nominais. A retificação da 0058 ajusta a grafia na finalidade das três operações para “Cessão de espaço na Exporural 2028”. O marcador institucional é nulo. A modalidade e os vínculos, independentemente do preço, determinam a exclusão comercial.

## Aplicação e reversão da 0057

O [arquivo Drizzle 0057](../../../drizzle/migrations/0057_exporural_cessoes_quadra_s.sql) roda na transação do migrador. O [espelho SQL](../../../supabase/migrations/20261219233000_exporural_quadras_instituicoes.sql) contém o mesmo corpo com BEGIN e COMMIT para o ensaio isolado. O script de QA compara os dois. Não executar os dois em sequência como lançamentos independentes.

Na 0057, a transferência direta mantém o S25 indisponível e preserva os documentos. A guarda recebe uma exceção transacional apenas para o par de operações e UUID conferidos. A própria transação restaura a definição original. O evento SPACE_CESSION_TRANSFERRED guarda a chave, a data, a migração, os valores e a composição anterior. Antes da 0058, a chave antiga da Emater rejeitava a lista histórica com sete lotes por divergência de escopo.

Antes do commit, qualquer inconsistência desfaz a carga inteira. Depois do commit, reverter a interface preserva os dados. Para desfazer uma destinação, conferir documentos e versões novamente, obter a decisão de retificação se houver instrumento vigente e preparar uma migração compensatória auditada. Travar os mesmos cinco UUIDs e operações, exigir a composição atual exata e restaurar apenas S25 à operação original com nova trilha. Para liberar os demais, manter os registros de criação e arquivar a abrangência e os preços antes de mudar a oferta. Nunca apagar contratos, eventos, operações ou o journal. S26 é somente controle.

## Prévia com a 0058

Os lotes cedidos mantêm o gramado sem faixas. O símbolo identifica as cessões institucionais e a marca da feira identifica Uso Fenasoja. A legenda segue a mesma regra. As faixas amarelas e azuis continuam reservadas às vendas em aberto e confirmadas. O teste de regressão em `src/test/spaceCession.test.tsx` verifica os dois marcadores e as duas fases de venda.

As capturas do Palco Semear usam o cenário isolado de 11 lotes do teste original. Execute `CESSION_QA_OUTPUT=/tmp/previa-palco node scripts/cessions/browser-qa.mjs --map-only` após `database-qa.mjs` e antes de `quadra-s-qa.mjs` com a prévia local ativa. As imagens da quadra S usam o cenário atualizado de 20 lotes.

O PostgreSQL de QA está isolado em loopback. Os preparadores recriam o banco descartável `gastronomy_qa`. Use uma instância exclusiva de teste, com `GASTRONOMY_QA_PORT` apontando para a porta dessa instância e `PLAYWRIGHT_PATH` para a instalação do Playwright com Chrome.

```sh
node scripts/gastronomy/setup-database.mjs --via-expressa-chopp --site-points --stallonne-fixture
node scripts/gastronomy/stallonne-database-qa.mjs --prepare-review
node scripts/cessions/database-qa.mjs
node scripts/cessions/quadra-s-qa.mjs
CESSION_REVIEW=1 node_modules/.bin/vite --config scripts/gastronomy/review.vite.config.ts
# Em outro terminal com as mesmas variáveis
node scripts/cessions/quadra-s-browser.mjs
CESSION_QA_OUTPUT=/tmp/cessoes-testes node scripts/cessions/quadra-s-browser.mjs --register-in-disposable-db
```

A carga de teste combina a geometria da quadra com dados comerciais de demonstração nos demais lotes. Os totais financeiros são apurados no banco conectado pela [consulta de conciliação](../../../scripts/cessions/quadra-s-reconcile.sql). As capturas abaixo são da prévia.

| Fluxo | Desktop | Celular emulado |
|---|---|---|
| Palco Semear, R72 | [Ver](mapa-r72-desktop.jpg) | [Ver](mapa-r72-celular.jpg) |
| Palco Semear à noite | [Ver](palco-noturno-desktop.jpg) | [Ver](palco-noturno-celular.jpg) |
| Quadra S | [Ver](quadra-desktop.jpg) | [Ver](quadra-celular.jpg) |
| AENORGS e QG | [Ver](s23-desktop.jpg) | [Ver](s23-celular.jpg) |
| Emater Ascar | [Ver](s25-desktop.jpg) | [Ver](s25-celular.jpg) |
| UNIJUÍ | [Ver](s28-desktop.jpg) | [Ver](s28-celular.jpg) |
| SETREM | [Ver](s27-desktop.jpg) | [Ver](s27-celular.jpg) |
| Transferência | [Ver](historico-desktop.jpg) | [Ver](historico-celular.jpg) |
| Cadastro | [Ver](cadastro-desktop.jpg) | [Ver](cadastro-celular.jpg) |
| Revisão | [Ver](revisao-desktop.jpg) | [Ver](revisao-celular.jpg) |

[Dashboard com 7 operações e 20 lotes](dashboard.jpg)

## Lançamento original da 0057 em 19/12/2026

O journal do banco registrou a linha 59 com `created_at = 1797723812745` e SHA-256 `be83dbcb39a99a01124a55b2eb50cd24fb7dc68bc28fa7e1707f5efb60e0fe8c`. A transferência foi auditada às 20h43 de Brasília. A guarda original foi restaurada. As duas RPCs de registro são restritas a usuários autenticados, com verificação de map.manage_sales. A rotina privada continua sem permissão de execução para anon e authenticated.

| Operação | Beneficiário | Quadra e lotes | Área (m²) | Documento |
| --- | --- | --- | ---: | --- |
| `805b6580-d024-4e61-b6cd-d24f3a987bbd` | AENORGS | S-21, S-22, S-23 | 1.350,00 | Aguardando anexo |
| `0fe4d599-fd7b-47af-95b7-1254cf675fae` | UNIJUI CAMPUS SANTA ROSA | S-25 | 450,00 | Aguardando anexo |
| `454792cf-b668-4fb2-9b57-0324ce60f2af` | SETREM | S-27 | 450,00 | Aguardando anexo |
| `e02f21cc-345d-4882-8dd2-a916b937ab64` | Emater Ascar | S-26, V-01, V-02, V-03, V-04, V-05 | 1.404,96 | Aguardando anexo |

Os cinco destinos tiveram valor de cessão e total contratual de R$ 0,00. A série de eventos passou de 15 para 20 com quatro novos SPACE_CEDED e uma transferência, mantendo a criação do S25 em 28/11/2026. Os cinco vínculos estão em UNAVAILABLE, ESPACO_CEDIDO e EXCLUIDO. Cada lote manteve os quatro campos originais, com R$ 6.300,00 na Renovação e R$ 6.930,00 na segunda etapa. Os controles S18–20, S24, S26, V01–05 e R69–72 mantiveram suas operações. A comparação do conteúdo dos demais lotes no projeto e das geometrias e identidades dos cinco destinos não apontou divergência.

## Conciliação da 0057 antes da retificação

Cada leitura consolida os três recortes na mesma consulta. As linhas são recortes sobrepostos, sem soma entre elas. As duas etapas usam os totais efetivos incluindo ajustes e a venda registrada para vendidos e abertos. O progresso segue `buildDashboardCommercialProgress`, com vendas em aberto e confirmadas no numerador. No parque há 57 preços pendentes na segunda etapa, antes e depois. Os totais dessa etapa abrangem os preços conhecidos. Nenhum destino ficou pendente de preço.

| Indicador | Parque | Exporural | Quadra S |
|---|---:|---:|---:|
| Inventário físico | 1.509 → 1.509 | 108 → 108 | 35 → 35 |
| Área física (m²) | 83.887,44 → 83.887,44 | 46.126,64 → 46.126,64 | 16.113,47 → 16.113,47 |
| Operações de cessão com lote no recorte | 4 → 7 | 4 → 7 | 3 → 6 |
| Lotes cedidos | 15 → 19 | 10 → 14 | 6 → 10 |
| Comercializáveis | 1.494 → 1.490 | 98 → 94 | 29 → 25 |
| Área comercializável (m²) | 78.386,65 → 76.586,65 | 41.580,81 → 39.780,81 | 13.451,64 → 11.651,64 |
| Disponíveis | 410 → 406 | 46 → 42 | 21 → 17 |
| Área disponível (m²) | 35.191,23 → 33.391,23 | 19.632,06 → 17.832,06 | 9.509,00 → 7.709,00 |
| Potencial da Renovação (R$) | 5.357.257,28 → 5.332.057,28 | 819.114,77 → 793.914,77 | 188.322,96 → 163.122,96 |
| Potencial da 2ª etapa (R$) | 5.344.255,05 → 5.316.535,05 | 853.789,66 → 826.069,66 | 201.635,55 → 173.915,55 |
| Disponível na Renovação (R$) | 1.837.930,90 → 1.812.730,90 | 347.319,20 → 322.119,20 | 133.126,00 → 107.926,00 |
| Disponível na 2ª etapa (R$) | 1.824.928,67 → 1.797.208,67 | 381.994,09 → 354.274,09 | 146.438,59 → 118.718,59 |
| Lotes vendidos | 1.005 → 1.005 | 45 → 45 | 5 → 5 |
| Lotes com venda aberta | 79 → 79 | 7 → 7 | 3 → 3 |
| Vendas confirmadas (R$) | 3.212.187,99 → 3.212.187,99 | 409.143,07 → 409.143,07 | 32.904,62 → 32.904,62 |
| Em andamento (R$) | 307.138,39 → 307.138,39 | 62.652,50 → 62.652,50 | 22.292,34 → 22.292,34 |
| Progresso por quantidade (%) | 72,56 → 72,75 | 53,06 → 55,32 | 27,59 → 32,00 |
| Progresso por área (%) | 55,11 → 56,40 | 52,79 → 55,17 | 29,31 → 33,84 |
| Progresso por valor da Renovação (%) | 65,69 → 66,00 | 57,60 → 59,43 | 29,31 → 33,84 |
| Progresso por valor da 2ª etapa (%) | 65,85 → 66,20 | 55,26 → 57,11 | 27,37 → 31,74 |

A queda de R$ 25.200,00 e R$ 27.720,00 resulta apenas de S21, S22, S23 e S27. S25 teve impacto adicional zero. A base física foi preservada. Não houve variação nos 271 pedidos, nas 4.343 parcelas, nos R$ 3.601.405,47 de parcelas pendentes de pedidos não revertidos, na quantidade de parcelas pagas (zero) ou nas 257 versões documentais. O total financeiro de cessões foi mantido em zero.

## Rotas verificadas na 0057, antes da retificação

- Na [lista publicada do parque](https://mapafenasoja.com/parque-completo?area=exporural&vista=lista), a aba anterior e uma nova entrada mostraram S21–23, S25–27 como cedidos e S24 como Uso Fenasoja. O recorte anônimo retornou somente o marcador nulo da cessão para cada um dos cinco destinos. A [consulta do S25](publicado-ficha.jpg) não exibiu preço, beneficiário nem ação contratual. [Ver a lista](publicado-lista.jpg).
- O link publicado da Exporural atualizou a destinação de S25 da Emater para UNIJUI CAMPUS SANTA ROSA pelo ciclo de revisão, com nome e finalidade nos cinco lotes. A segunda entrada confirmou a leitura. Os dois escopos omitiram identificadores da operação, preços originais, documentos e assinaturas.
- A [Gestão](https://fenasojagestao.com/mapa-comercial) encaminhou a sessão anônima ao login. O frontend da [PR 320](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/320) foi publicado pelo Lovable. A revisão com dois lotes de quadras diferentes foi cancelada sem registrar uma cessão. O Lovable registrou a migração e os tipos no [commit ce726dc8](https://github.com/leomateus620-pixel/expo-logistics-hub/commit/ce726dc876238e74c37e4045d855594cec9cfe1f).

No Chrome de teste, os dois formulários recuperaram a confirmação com a mesma chave após uma resposta descartada após o commit. O instrumento fictício foi anexado e assinado apenas no PostgreSQL descartável. A suíte de 154 arquivos passou com 1.230 testes. O teste de entrada da presidência aguarda o carregamento inicial do módulo assíncrono e verifica que a consulta não abre ações privadas.
