# Mapa Fenasoja · Parque Completo

A entrada pública é [mapafenasoja.com/parque-completo](https://mapafenasoja.com/parque-completo). O cabeçalho reúne navegação por setor, pavilhões, legenda e alternância Mapa/Lista. Os lotes abrem no primeiro toque. Os botões nas coberturas e o diretório de pavilhões abrem a planta na mesma guia. A saída restaura a vista e o foco. A URL aceita apenas uma área conhecida e a opção Lista, por exemplo `?area=pavilhao-13&vista=lista`.

## Publicação homologada

Na Gestão, o diálogo **Links públicos** inclui o cartão **Parque Completo** abaixo das áreas externas. O cartão abre ou copia o endereço canônico. A consulta de ativação retorna apenas um booleano. Em caso de retirada, o cartão indica que a publicação está pausada.

A referência independente é a relação de lotes comerciais vigentes por projeto, UUID de segmento, UUID do pavilhão pai e as doze exceções cadastrais revisadas do Automóvel. A migração de revisão compara o SHA-256 dos UUIDs dos lotes em ordem, a quantidade e o conjunto exato com os resultados do escopo dedicado. Qualquer diferença impede a inclusão. O projeto aprovado é `0538d132-34dd-4347-a33c-526edac7339c`. A tabela apresenta o inventário do banco conferido pelo conector Lovable. Os testes de navegador usam vendas sintéticas.

| Área publicada | Entidade do mapa | UUID canônico de segmento ou de pavilhão | Itens |
| --- | --- | --- | ---: |
| Exporural | Segmento | `feb6fcb7-5bc4-4725-ad74-d408a7b56522` | 108 |
| Indústria, Comércio e Serviços — área externa | Segmento | `a9c4e36d-acd3-4211-b56a-3e1d1359e073` | 105 |
| Espaço do Automóvel | Segmento + exceções | `690c21cb-51b0-43df-b73e-a38960521df5` | 64 |
| Pavilhão 1 | B1 | `79613909-7b3b-4935-bb7b-106f32ba925f` | 190 |
| Pavilhão 3 | B6 | `1023eed6-1c09-40cc-94f2-14df5452d767` | 214 |
| Pavilhão 5 | B8 | `93e05f88-fa8e-4cc3-8294-f3f7fbd29053` | 81 |
| Pavilhão 8 | B4 | `fd3ad68b-e587-4655-93e0-879e997cbea9` | 114 |
| Pavilhão 12 | B3 | `a020da30-9d3c-4d1b-8851-379f067eacdd` | 258 |
| Pavilhão 13 | B5 | `e8e160bb-bed0-4c88-8dbd-cfb4db54c211` | 104 |
| Pavilhão 14 | B2 | `9e6158b2-a96b-4919-9b47-eed33205737d` | 186 |

São 277 lotes externos e 1.147 itens nos sete pavilhões. Dois pontos de alimentação publicados têm ficha e entrada na Lista, sem polígono de módulo. A consulta ao segmento de Indústria, Comércio e Serviços encontrou ainda 1.063 itens internos, contados à parte. O catálogo possui Pavilhão 7/B10, mas falta uma publicação dedicada ativa e aprovada para incluí-lo neste conjunto.

O Automóvel reúne 52 entidades do segmento e 12 exceções identificadas por UUID, nas quadras Q e V. V06 corresponde à entidade `5ea57dcf-bb10-41f4-823e-f707d38c70b2` e ao lote `3aabd05c-5c77-4c3c-bbcd-7cb91c982eaa`. A união usa o UUID do lote. Em interseções externas, a precedência é Automóvel, Indústria/Comércio/Serviços, Exporural. Cada módulo e cada ficha interna exigem o pavilhão pai correspondente.

## Leitura e atualização

| Leitura | Conteúdo enviado |
| --- | --- |
| Manifesto | Slugs ativos, indicação de acesso e assinaturas opacas de autorização, geometria e revisão |
| Cena exterior | Silhuetas, anéis, cotas, identificador cartográfico, orientação e indicação de contorno. O botão do pavilhão depende da autorização do servidor |
| Inventário, Lista e pesquisa | Identidade pública do lote, número oficial, quadra, metragem, disponibilidade e a projeção de empresa, pacote ou cessão autorizada naquele escopo |
| Ficha | Revalidação do lote e do escopo. Infraestrutura e valores públicos de renovação e segunda etapa identificados. Pacotes, cessões e preço sob consulta seguem a projeção dedicada |
| Imagem de empresa | A ficha de uma venda confirmada e elegível recebe uma miniatura WebP de 96 × 96, vinculada ao mesmo objeto privado do pedido. O mapa cria a URL da imagem em memória e a revoga ao fechar a ficha |
| Telemetria | Contadores por dia, escopo e tipo de evento, em tabela própria. Erros públicos usam mensagens genéricas |

Cada consulta usa a chave pública anônima, omite credenciais de sessão e usa `no-store`. A verificação ocorre a cada 15 segundos com a janela ativa, também ao recuperar foco e conexão. Confirmação, cancelamento ou revisão no Financeiro mudam a disponibilidade pública segundo as mesmas regras dos links dedicados. A lista e a pintura mudam com a revisão comercial. A câmera e a geometria permanecem montadas durante uma venda. Uma perda de autorização retira ficha, lote, empresas e seleção. Uma falha de consulta mostra o estado de indisponibilidade. As plantas são importadas pelo identificador técnico de um único pavilhão. A Lista funciona diretamente, inclusive sem WebGL.

## Conferência visual

| Vista | Desktop | Celular emulado |
| --- | --- | --- |
| Parque | [Visão geral](desktop-parque.jpg) | [Visão geral](celular-parque.jpg) |
| Interior | [Pavilhão](desktop-pavilhao.jpg) | [Pavilhão](celular-pavilhao.jpg) |
| Ficha | [Lote](desktop-ficha.jpg) | [Lote](celular-ficha.jpg) |
| Lista | [Lista](desktop-lista.jpg) | [Lista](celular-lista.jpg) |
| Links públicos na Gestão | [Cartão do parque](desktop-links.jpg) | [Cartão do parque](celular-links.jpg) |

A cena usa o mesmo CommercialMapCanvas e as plantas nativas da Gestão. Os terrenos, vias, pavilhões e marcos vêm do mesmo modelo. Na Exporural, o código cartográfico do perímetro conserva o modo de contorno e as cotas originais de pavimentação. Na Avenida Benvenuto de Conti e na Praça das Nações, o piso e as estruturas residentes entram no primeiro quadro utilizável. O teste usa raios verticais sobre a cartografia aprovada e as mesmas posições de câmera. [Exporural](superficie-parque-exporural.jpg) · [Avenida](superficie-parque-benvenuto.jpg) · [Praça](superficie-parque-nacoes.jpg) · [Amostras de superfícies](superficies.json)

## Verificação e desempenho

As medições usam builds de produção, Chrome 158 em um Mac Apple M5, rede limitada a 8 Mbit/s de download, 2 Mbit/s de upload e 35 ms de latência. Desktop usa 1.440 × 900. O perfil móvel usa 390 × 844, toque, escala de pixel 1 e CPU limitada a um terço, no mesmo Mac. A medição de abertura começa na navegação normal. Depois da prontidão, o coletor aplica as mesmas coordenadas de câmera para medir os gestos. O cronômetro termina no quadro interativo ou no primeiro botão utilizável em Lista. Bytes são os transferidos até esse ponto. O cache quente inclui revalidação do inventário público. A Gestão usou a entrada diagnóstica com dados sintéticos embutidos. O tempo do banco foi medido separadamente. Não houve aparelho móvel físico disponível.

| Entrada | Bytes no desktop, frio / quente | Desktop até uso, frio / quente | Celular até uso, frio / quente | p95 do gesto no celular, frio / quente |
| --- | ---: | ---: | ---: | ---: |
| Parque completo | 1.803.814 / 23.945 | 4,44 s / 2,55 s | 7,62 s / 5,38 s | 16,7 ms / 16,7 ms |
| Gestão | 1.901.540 / 1.215 | 4,83 s / 3,15 s | 7,85 s / 5,82 s | 33,3 ms / 33,3 ms |
| Dedicado Exporural | 1.634.678 / 59.514 | 3,46 s / 1,57 s | 5,03 s / 2,79 s | 16,8 ms / 16,8 ms |
| Dedicado ICS externa | 1.628.151 / 52.987 | 3,47 s / 1,60 s | 5,02 s / 2,92 s | 16,8 ms / 16,7 ms |
| Dedicado Automóvel | 1.624.785 / 49.621 | 3,59 s / 1,53 s | 5,09 s / 2,94 s | 16,8 ms / 16,8 ms |
| Lista do parque | 314.311 / 7.388 | 1,34 s / 0,25 s | 1,37 s / 0,28 s | — |
| Lista da Exporural | 580.287 / 19.786 | 1,85 s / 0,26 s | 1,87 s / 0,26 s | — |

O parque transfere menos bytes iniciais que a Gestão e mais que um link de setor, pois mostra três inventários externos e o contexto do parque na mesma vista. A Lista do parque abriu mais cedo e transferiu menos bytes que a Lista dedicada nos dois perfis. Nenhum interior e nenhum logo são requisitados na abertura exterior. A conexão de homologação com o banco mediu, em uma transação revertida, 2.021 ms e 561 ms antes e depois da otimização da revisão externa, e 1.247 ms e 173 ms no Pavilhão 13. A comparação dos dez escopos confirmou igualdade de todos os campos das revisões dedicadas, exceto o relógio de resposta. [Medições detalhadas](performance.json)

O roteiro cobre os três setores, todos os sete pavilhões, toque em lote e módulo, teclado, zoom/órbita, navegação rápida entre plantas, Voltar/Avançar, recarga, revogação durante a visita, falha de rede e Lista sem WebGL. Usa a troca de disponibilidade em uma sessão aberta para conferir a mesma ficha e o mesmo canvas antes e depois da confirmação de uma venda. Os testes no PostgreSQL isolado incluem campos privados-sentinela, negativa de acesso anônimo aos objetos internos, revisão, pacotes, cessões e revogação do conjunto e de escopos. A base anterior e a candidata passaram pela mesma comparação de câmera, texto da Lista e da ficha em todos os 11 links dedicados do catálogo, incluindo um Pavilhão 7 exclusivamente sintético. [Navegação e recursos](e2e.json) · [Comparação com o main](dedicated-parity.json)

Após cinco revisitas ao Pavilhão 13, os buffers do Chrome permaneceram em 37,1 MiB a partir do segundo retorno, com 451 nós DOM. Antes da liberação dos recursos compartilhados do renderer, chegaram a 102,1 MiB e 991 nós no mesmo roteiro. Nos ciclos por pavilhões distintos, o exterior manteve um canvas, e os testes registram separadamente recursos WebGL e heap após coleta. A medição inclui o código das plantas já visitadas. [Revisitas ao mesmo pavilhão](memoria.json)

Os 221 contratos do workflow público passaram, assim como os testes no PostgreSQL isolado, a checagem de tipos e o build. A execução completa na base obteve 4.608 aprovações em 4.695 testes. A candidata obteve 4.611 em 4.698. As mesmas 87 verificações falharam nas duas execuções, comparadas pelo nome do arquivo e do caso. O projeto já declarava dois plugins Lovable que faltavam no lockfile do npm. A sincronização dessas duas entradas também foi validada com instalação limpa simulada.

## Ativação e retorno

1. Aplicar pelo conector Lovable, pela ordem, as migrações `20261130200000_public_park`, `20261130200100_public_park_review`, `20261130200200_public_park_revision_filter` e `20261130214000_public_park_logo_preview`. Conferir o SHA-256 do conteúdo registrado em `supabase_migrations.schema_migrations`. A criação inicia com o parque desativado.
2. Publicar a aplicação. No domínio canônico, verificar abertura direta e recarga com a credencial anônima, tanto da vista exterior como de um pavilhão e da Lista. A ficha usa a leitura `public_park_lot`. O envio de uma marca pela Gestão grava a miniatura nos metadados do mesmo arquivo privado. O banco valida o formato e entrega somente a imagem da ficha autorizada. Para objetos que só tenham o original, a ficha conserva a identidade textual aprovada. Em 30/11/2026 o banco tinha zero arquivos de logotipos e zero pedidos com imagem para migrar.
3. Ativar a publicação com `UPDATE app_private.park_publication SET active=true WHERE singleton AND project_id='0538d132-34dd-4347-a33c-526edac7339c'`. Conferir os dez escopos e os totais da matriz, incluindo a ausência de um botão do Pavilhão 7. A integração editorial com o site oficial é independente.
4. Para suspender somente uma área, usar `UPDATE app_private.park_scopes SET active=false WHERE slug='pavilhao-13'`. O link dedicado continua regido pelo próprio consentimento. Revogar ou deixar expirar o link dedicado retira o escopo do parque assim que o servidor recalcula a autorização. Uma renovação com novo ID exige uma nova revisão para a união.
5. Para interromper toda a publicação, usar `UPDATE app_private.park_publication SET active=false WHERE singleton`. Manifesto, inventário, geometria e fichas passam a rejeitar novas leituras. Os links dedicados preservam seu estado. O retorno requer a mesma verificação da matriz antes de reativar. A otimização do cálculo de revisão pode ser revertida isoladamente restabelecendo a função de `20261127150000_commercial_stallonne_package.sql`.

### Reprodução

Usar Node 22, `npm install`, `npm run typecheck`, `npm run build` e `npm test`. Para os contratos SQL, apontar `PGLITE_MODULE` para o arquivo `dist/index.js` de `@electric-sql/pglite@0.3.15` e executar `node scripts/public-map-sold-companies-db-qa.mjs`. O workflow Public Map contracts faz a mesma verificação.

Com Chrome e Playwright, `node scripts/public-park/logo-upload.cjs` verifica o envio de uma imagem sintética pela rotina de venda, o vínculo com o pedido e a decodificação da miniatura. A suíte de navegação também abre a marca em uma ficha externa e em uma ficha de pavilhão após a confirmação de venda.

Para Chrome, gerar o inventário sintético com `npx vite-node scripts/public-park/fixtures.ts /tmp/park-fixture.json`. Fazer os builds da base e da candidata com `VITE_COMMERCIAL_MAP_DIAGNOSTICS=true`. Servir a candidata em 56330 e o main de referência em 56331 com `node scripts/public-park/preview.cjs DIST FIXTURE PORT`. Executar `e2e.cjs`, `measure.cjs` e `dedicated-parity.cjs` em `scripts/public-park`. `PLAYWRIGHT_MODULE` aceita a localização de uma instalação existente. Para o teste de superfícies, servir em 56333 o mesmo fixture com a geometria externa autorizada de `public_park_geometry(null)` e as parcelas correspondentes de `public_park_inventory(null)`, substituindo as condições comerciais por dados sintéticos, e executar `surfaces.cjs`.
