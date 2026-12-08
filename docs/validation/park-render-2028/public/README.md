# Parque Completo público

A entrada exercitada foi `/parque-completo`. O navegador abriu uma sessão anônima, recebeu o manifesto, buscou inventário e geometria em paralelo no escopo aprovado e solicitou a ficha somente após uma seleção. O teste local usa o mesmo arquivo produzido por `scripts/public-park/fixtures.ts` nos dois builds. Ele contém 264 lotes externos e 1.145 módulos distribuídos pelos sete pavilhões aprovados no ensaio. Os registros comerciais são sintéticos.

## Aparência nas três escalas

As capturas comparam a base `4b971b9a` com a candidata `7932a2c3`. Cada imagem preserva os 1.366 × 768 pixels de cada captura. A base ocupa a metade esquerda e a candidata, a direita. O canvas público mede 1.366 × 695 pixels. A câmera usa FOV de 38°, DPR 1, Natural quente, dia, qualidade HIGH fixada depois do primeiro gesto e o caminho de renderização direto do Parque Completo. Os cabeçalhos e controles mantêm a altura própria de cada produto.

| Pose | Comparação |
| --- | --- |
| Aérea | [Parque e limites da pastagem](01-geral.webp) |
| Oblíqua baixa | [Horizonte, acessos e árvores](03-horizonte.webp) |
| Aproximação | [Cobertura, números, sinalização e piso](05-pavilhoes.webp) |
| Interior publicado | [Pavilhão 13](pavilhao-13.webp) |

Nas três poses, a comparação automática conferiu posição, alvo, FOV, DPR e perfil efetivo iguais nas duas revisões. Na candidata, posição, alvo e zoom da vista exterior estabilizada também coincidiram antes da entrada pelo diretório e depois da saída do Pavilhão 13. [Metadados da base](base-poses.json) · [Metadados da candidata](candidate-poses.json)

As três vistas foram amostradas depois da montagem das camadas. O renderer manteve a contagem de chamadas, texturas e geometrias e reteve um programa a menos na candidata. As contagens de triângulos refletem o frame daquela pose.

| Vista | Draw calls (base e candidata) | Triângulos base → candidata | Texturas / geometrias (ambas) | Programas base → candidata |
| --- | ---: | ---: | ---: | ---: |
| Aérea | 850 | 629.543 → 629.471 | 112 / 606 | 151 → 150 |
| Horizonte | 690 | 615.380 → 615.356 | 113 / 611 | 151 → 150 |
| Pavilhões | 503 | 377.344 → 377.344 | 113 / 599 | 151 → 150 |

O vídeo acompanha a abertura de uma ficha pelo teclado, o acesso pelo diretório ao Pavilhão 13, a consulta de um módulo e o retorno ao parque. A gravação foi feita separadamente da série cronometrada. [Percurso público](percurso-publico.webm)

## Cobertura funcional

| Ambiente | Entrada e resultado |
| --- | --- |
| Chrome desktop e toque emulado, produção local com RPCs sintéticas (combinado com `03ef9da1`) | Seleção no canvas dos três setores. Perda real de contexto WebGL seguida de restauração no mesmo canvas antes da retomada dos controles e da seleção. Atualização de venda externa e interna, ficha com miniatura autorizada e mesmo canvas. Abertura e retorno em sete pavilhões. P7 oculto, recarga, histórico, retirada de setor, resposta de geometria obsoleta, falha de rede e Lista sem WebGL. [Resultados e latências de seleção](e2e.json) |
| Chrome em produção local, publicação retirada na fixture | Somente o manifesto foi consultado. A rota mostrou “Publicação indisponível” sem ficha, lista ou canvas. [Resultado](public-withdrawn.json) |
| Chrome, cinco ciclos exterior → P13 → exterior (`6fa4ac99`) | Após o segundo retorno, 549 nós DOM e 269 listeners nas quatro leituras restantes. O armazenamento externo do V8 ficou em 38,72 MB. Após GC, o heap JS subiu de 53,38 a 57,34 MB no mesmo trecho. Esta janela não estabelece um platô para o heap. [Série](memoria.json) |
| Links dedicados, base e combinado com `03ef9da1`, mesmo snapshot de escopo | Três áreas e oito pavilhões com câmera, Lista e ficha idênticas. Todos passaram o limite de 3% de pixels com diferença de canal acima de 8 e média abaixo de 1,5. A maior diferença ocorreu no P14 (1,8843%; média 0,8002). [Onze comparações](dedicados.json) |
| WebKit 26.5, aparelho móvel emulado no Mac, build local da candidata | Ficha em Lista com toque e rotação de 390 × 844 para 844 × 390. O botão Fechar mediu 44 × 44 pixels CSS e permaneceu visível em ambos os tamanhos. [Geometria observada](webkit-list.json) |
| WebKit 26.5, tela e toque móveis emulados no Mac M5, `7932a2c3` | Toque sobre o polígono do lote no exterior e no interior de P13 conferiu o UUID autorizado de cada ficha. Fechamento e retorno funcionaram. Rotação de 390 × 844 para 844 × 390 manteve a saúde do canvas, DPR 1 e a largura do conteúdo. [Percurso 3D](webkit-3d.json) |
| PostgreSQL isolado, dados sintéticos | As projeções anônimas, chaves de revisão e regras de expiração passaram em PGlite 0.3.15. Em oito conexões PostgreSQL simultâneas, a emissão retornou o mesmo QR vigente e o código expirado continuou expirado. [Saída das suítes](sql.txt) |
| Build da candidata em loopback com RPCs reais da publicação, Chrome anônimo (revisão `7932a2c3`) | Os quatro RPCs de leitura responderam 200. A ficha externa, recarga, interior do Pavilhão 13, detalhe do módulo, retorno e Lista com 277 itens passaram. Os contadores de visitas foram interceptados e o relatório guarda apenas nomes das operações e seus resultados. [Verificação integrada](live-candidate.json) |
| Serviço publicado, Chrome anônimo, 7 de dezembro de 2026 às 21h18, horário de Brasília | O arquivo de entrada observado foi `/assets/index-D3QXaAcC.js`. A Lista mostrou 277 espaços externos. Ficha, link direto para a Lista do Pavilhão 13 com 104 espaços e retorno funcionaram. A versão Git da publicação não é exposta pelo HTML. [Requisições e contagens](public-published.json) |

As contagens do ensaio correspondem ao fixture e ao horário da leitura do ambiente publicado. Nenhuma delas determina acesso no aplicativo.

## Prontidão pública

Na primeira candidata, o canvas confirmava controles e quadros preparados dentro da mesma tentativa. A página pública só verificava essa transição no evento periódico de saúde ou em uma consulta de 500 ms. Em cinco aberturas frias, a diferença entre a marca interativa do renderer e a liberação da rota variou de 150 a 182 ms. Nas cinco quentes, variou de 224 a 237 ms. A revisão `03ef9da1` passou a avisar a página no próprio quadro que satisfaz os critérios. O evento vem do canvas que pertence àquela página. A página relê a saúde do canvas e a prontidão da tentativa atual. Os testes cobrem a consulta de fallback, eventuais sinais de outro canvas, perda do contexto e restauração. [Intervalos observados](preparacao-publica.json)

## Abertura e primeiro gesto

A série principal alternou dez pares de builds Vite entre a base `4b971b9a` e a candidata `7932a2c3`. Cada par abriu um contexto novo e repetiu a navegação no mesmo contexto para aquecer o cache. O Chrome 158 headless usou Metal na GPU Apple M5, sem limitação de CPU. As condições foram 1.366 × 768, DPR 1, modo Automático, orçamento efetivo HIGH, Natural quente, pose aérea inicial e rede CDP de 8/2 Mb/s com 35 ms. O ensaio exerceu a entrada anônima real, com as respostas das quatro consultas públicas servidas pelo fixture de loopback. O navegador fez uma rotação com o mouse assim que a rota liberou os controles. A medição do gesto aguarda a alteração da orientação da câmera e mais um rAF. A ficha foi aberta com Enter e aguardou conteúdo autorizado e rAF.

| Mediana por navegação | Fria · base | Fria · candidata | Quente · base | Quente · candidata |
| --- | ---: | ---: | ---: | ---: |
| Cabeçalho da interface (ms) | 933,9 | 917,1 | 76,8 | 77,8 |
| Liberação da rota (ms) | 4201,6 | 3540,8 | 2231,7 | 1497,0 |
| Navegação até o primeiro gesto respondido (ms) | 4280,2 | 3622,2 | 2295,4 | 1562,6 |
| Primeiro gesto até o quadro observado (ms) | 27,8 | 27,9 | 32,1 | 32,1 |
| Enter até a ficha preenchida (ms) | 59,0 | 57,6 | 56,9 | 57,0 |
| IQR da liberação (ms) | 4165,7–4349,1 | 3484,4–3550,2 | 2229,3–2233,1 | 1496,7–1498,7 |
| p90 da liberação (ms, 10 execuções) | 4469,4 | 3682,0 | 2235,1 | 1512,5 |
| Transferência até a liberação (kB decimais) | 1777,9 | 1583,2 | 24,2 | 24,2 |
| p95 entre rAF no percurso (ms) | 16,7 | 16,8 | 16,8 | 16,8 |
| Pausas > 50 / > 100 ms no percurso (total) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Comando interativo do renderer até liberação da rota (ms) | 422,4 | 5,2 | 480,7 | 5,4 |

A cena essencial caiu de 955 para 717 ms na abertura fria (−24,9%). Entre a navegação inicial e a resposta ao primeiro gesto, a economia mediana foi de 658 ms a frio e 733 ms a quente. O primeiro arrasto conservou a mediana de 28 ms a frio e 32 ms a quente.

Uma primeira coleta foi interrompida quando outra automação gráfica usava o Mac. As observações desse ensaio foram preservadas. A comparação principal começou novamente com dez pares predefinidos depois de essa automação encerrar. A amostragem de processos, durante as navegações principais, detectou uma sessão headless externa em uma de 41 leituras. Todas as 40 navegações entraram no resultado. [Ensaios concorrentes](serie-concorrente.json) · [Dados brutos desses ensaios](amostras-concorrentes.json.gz)

As séries amostram callbacks do navegador. Capturas, gravação, diagnóstico de GPU e revalidações comerciais foram executados separadamente. A cauda de inicialização usa p90 com dez amostras, enquanto o p95 dos intervalos agrupa os frames das dez rotações de cada condição. [Série completa](serie.json) · [Dispersão, contadores e estágios](resumo-serie.json)

Na candidata fria, o manifesto levou 43,2 ms. O inventário e a geometria começaram em 964,1 e 964,2 ms após a navegação, terminaram em 1026,7 e 1071,7 ms e pesaram 5138 e 16350 bytes compactados. A consulta exclusiva da ficha levou 45,8 ms. Nenhuma abertura ou primeira rotação transferiu os rasters oficiais ou conteúdo no diretório B12.

## Toque e CPU limitada

A série móvel alternou três pares com 390 × 844 pixels CSS, DPR 1, CPU Chromium limitada a 3× e a mesma rede de 8/2 Mb/s com 35 ms. O Chrome usou a GPU Metal do Mac M5. O CDP enviou uma pinça de dois contatos ao canvas na primeira liberação dos controles. A medição exigiu alteração na distância da câmera ao alvo e aguardou mais um rAF. Para a ficha, um toque sobre um polígono autorizado precisou resolver o UUID projetado pela fixture e apresentar o detalhe completo. As entradas frias e quentes foram medidas separadamente.

| Métrica | Fria · base | Fria · candidata | Quente · base | Quente · candidata |
| --- | ---: | ---: | ---: | ---: |
| Navegação até a resposta à primeira pinça (ms) | 6399,4 | 5324,7 | 4024,2 | 3099,4 |
| Início da pinça até o quadro com zoom alterado (ms) | 48,4 | 48,6 | 50,2 | 50,1 |
| Toque até a ficha preenchida (ms) | 97,8 | 86,5 | 72,9 | 84,7 |
| p95 dos intervalos rAF no gesto (ms) | 16,7 | 16,7 | 16,8 | 16,7 |

A pinça respondeu 1,07 s antes a frio e 0,92 s antes a quente. A candidata atingiu 5,32 s a frio, 0,32 s acima do limite superior do alvo de projeto. Nas doze navegações, o primeiro toque de seleção resolveu o UUID esperado, o orçamento permaneceu HIGH, o buffer mediu 390 × 738 e o DPR efetivo foi 1. Na ficha quente, a mediana subiu de 72,9 para 84,7 ms e os intervalos observados se sobrepõem (70,6–81,3 e 68,7–85,9 ms).

Os tempos de ação são medianas de três sessões por condição. O p95 utiliza todos os intervalos de quadro observados durante as três pinças. Os valores individuais e o intervalo mínimo–máximo estão no relatório. Os ensaios físicos de iPhone e Android continuam em aberto. [Série móvel com CPU 3×](mobile-cpu.json)

Para repetir, use `PARK_MOBILE_CPU=1 PARK_FIXTURE=/tmp/park-fixture.json node scripts/public-park/review-series.cjs PORTA_BASE PORTA_CANDIDATA /tmp/mobile.json 3`.

## Smoke com renderização por software

O Chrome abriu uma sessão fria por revisão em 800 × 600, DPR 1, rede de 8/2 Mb/s com 35 ms e CPU sem limitação. Cada tentativa teve teto de 45 s. A string do contexto WebGL confirmou ANGLE/Vulkan com dispositivo e driver SwiftShader nas duas aberturas.

| Observação (s) | Base | Candidata |
| --- | ---: | ---: |
| Navegação até liberar os controles | 7,10 | 6,67 |
| Navegação até o primeiro quadro com resposta ao arrasto | 29,73 | 29,37 |
| Início do arrasto até o quadro observado | 2,78 | 2,84 |

As duas tentativas concluíram o gesto sem perda de contexto. O tempo desde a navegação incorpora a entrega do comando pela automação. Um par por software permite verificar o caminho funcional e expõe a demora do arrasto nesse ambiente. A variabilidade e o desempenho de placas físicas exigem outras amostras. [Observações e renderer](software-smoke.json)

Para repetir, execute `node scripts/public-park/software-smoke.cjs PORTA_BASE PORTA_CANDIDATA /tmp/software.json`.

## Diagnóstico de CPU isolado

A preparação dos 44 rótulos territoriais percorre contornos para posicionar nomes de ruas e quadras. A base testava pertinência e distância separadamente e calculava uma raiz por aresta. A candidata acumula a distância ao quadrado e a paridade de cruzamentos na mesma passagem e aplica a raiz ao mínimo. Uma âncora oficial válida também dispensa a busca de um ponto alternativo por subdivisão. Dez execuções alternadas em Node 24.22.3 deram medianas de **14,04 ms na base e 7,46 ms na candidata**. O ensaio conferiu o mesmo identificador, ponto e folga em todos os rótulos, com tolerância de 10⁻⁸. A comparação de limite, furos, obstáculos e orientações do contorno fica em `soldLotPresentation.test.ts`. [Amostras](anchors-cpu.json)

Na ordenação da Lista e da navegação por teclado, reutilizar o mesmo comparador numérico `pt-BR` levou a mediana das duas ordenações de 3,58 a 0,19 ms para os 264 registros externos sintéticos, em 20 execuções de cada versão. As sequências de UUIDs coincidiram. A inicialização única de Intl fica fora dessa janela de ordenação. Os dois ensaios de CPU medem trechos isolados. [Amostras de ordenação](ordering-cpu.json)

## Reprodução

1. Compilar as revisões com Vite em modo de produção e `VITE_COMMERCIAL_MAP_DIAGNOSTICS=true`. Gerar um único arquivo com `vite-node scripts/public-park/fixtures.ts /tmp/park-fixture.json`.
2. Servir as duas saídas com `node scripts/public-park/preview.cjs DIST /tmp/park-fixture.json PORTA`. Os servidores escutam em loopback e o Chrome resolve o host público localmente.
3. Executar `node scripts/public-park/review-series.cjs PORTA_BASE PORTA_CANDIDATA /tmp/serie.json 10` para alternar as revisões. Executar `node scripts/public-park/render-review.cjs PORTA DIRETORIO` separadamente para as imagens. Na candidata, `PARK_VIDEO=1` grava o percurso e `PARK_REVIEW_REVISION=1` exercita uma mudança de disponibilidade na fixture.
4. Para conferir a publicação real com os recursos da candidata local, executar `node scripts/public-park/publication-review.cjs PORTA /tmp/integracao.json`. Esse ensaio permite apenas a leitura através da projeção anônima e intercepta o contador de visitas. O relatório guarda resultados e nomes de RPCs sem conteúdo cadastral.
5. Rodar `scripts/public-park/e2e.cjs`, `dedicated-parity.cjs` e `memory-cycles.cjs` com Node. `PARK_TEST_OUTPUT` permite separar as saídas da homologação anterior. Para reproduzir o ensaio de CPU, usar `node scripts/commercial-map-performance/territorial-labels-cpu.cjs WORKTREE_BASE WORKTREE_CANDIDATA /tmp/ancoras.json`.

O teste de toque WebKit pode ser repetido com `node scripts/public-park/webkit-touch.cjs PORTA /tmp/park-fixture.json /tmp/webkit.json`. Os ensaios móveis foram executados no Mac. Safari em iPhone físico, Android físico e pinça no hardware continuam sem medição nesta matriz pública.
