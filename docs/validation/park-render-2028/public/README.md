# Parque Completo público

A entrada exercitada foi `/parque-completo`. O navegador abriu uma sessão anônima, recebeu o manifesto, buscou inventário e geometria em paralelo no escopo aprovado e solicitou a ficha somente após uma seleção. O teste local usa o mesmo arquivo produzido por `scripts/public-park/fixtures.ts` nos dois builds. Ele contém 264 lotes externos e 1.145 módulos distribuídos pelos sete pavilhões aprovados no ensaio. Os registros comerciais são sintéticos.

## Aparência nas três escalas

As capturas comparam a base `4b971b9a` com a revisão visual `8cbc9248`. Cada imagem preserva os 1.366 × 768 pixels de cada captura. A base ocupa a metade esquerda e a candidata, a direita. O canvas público mede 1.366 × 695 pixels. A câmera usa FOV de 38°, DPR 1, Natural quente, dia, qualidade HIGH fixada depois do primeiro gesto e o caminho de renderização direto do Parque Completo. Os cabeçalhos e controles mantêm a altura própria de cada produto.

| Pose | Comparação |
| --- | --- |
| Aérea | [Parque e limites da pastagem](01-geral.webp) |
| Oblíqua baixa | [Horizonte, acessos e árvores](03-horizonte.webp) |
| Aproximação | [Cobertura, números, sinalização e piso](05-pavilhoes.webp) |
| Interior publicado | [Pavilhão 13](pavilhao-13.webp) |

Nas três poses, a comparação automática conferiu posição, alvo, FOV, DPR e perfil efetivo iguais nas duas revisões. Na candidata, posição, alvo e zoom da vista exterior estabilizada também coincidiram antes da entrada pelo diretório e depois da saída do Pavilhão 13. [Metadados da base](base-poses.json) · [Metadados da candidata](candidate-poses.json)

O vídeo acompanha a abertura de uma ficha pelo teclado, o acesso pelo diretório ao Pavilhão 13, a consulta de um módulo e o retorno ao parque. A gravação foi feita separadamente da série cronometrada. [Percurso público](percurso-publico.webm)

## Cobertura funcional

| Ambiente | Entrada e resultado |
| --- | --- |
| Chrome desktop e toque emulado, produção local com RPCs sintéticas (combinado com `03ef9da1`) | Seleção no canvas dos três setores. Perda real de contexto WebGL seguida de restauração no mesmo canvas antes da retomada dos controles e da seleção. Atualização de venda externa e interna, ficha com miniatura autorizada e mesmo canvas. Abertura e retorno em sete pavilhões. P7 oculto, recarga, histórico, retirada de setor, resposta de geometria obsoleta, falha de rede e Lista sem WebGL. [Resultados e latências de seleção](e2e.json) |
| Chrome em produção local, publicação retirada na fixture | Somente o manifesto foi consultado. A rota mostrou “Publicação indisponível” sem ficha, lista ou canvas. [Resultado](public-withdrawn.json) |
| Chrome, cinco ciclos exterior → P13 → exterior (`6fa4ac99`) | Após o segundo retorno, 549 nós DOM e 269 listeners nas quatro leituras restantes. O armazenamento externo do V8 ficou em 38,72 MB. Após GC, o heap JS subiu de 53,38 a 57,34 MB no mesmo trecho. Esta janela não estabelece um platô para o heap. [Série](memoria.json) |
| Links dedicados, base e combinado com `03ef9da1`, mesmo snapshot de escopo | Três áreas e oito pavilhões com câmera, Lista e ficha idênticas. Todos passaram o limite de 3% de pixels com diferença de canal acima de 8 e média abaixo de 1,5. A maior diferença ocorreu no P14 (1,8843%; média 0,8002). [Onze comparações](dedicados.json) |
| WebKit 26.5, aparelho móvel emulado no Mac, build local da candidata | Ficha em Lista com toque e rotação de 390 × 844 para 844 × 390. O botão Fechar mediu 44 × 44 pixels CSS e permaneceu visível em ambos os tamanhos. [Geometria observada](webkit-list.json) |
| PostgreSQL isolado, dados sintéticos | As projeções anônimas, chaves de revisão e regras de expiração passaram em PGlite 0.3.15. Em oito conexões PostgreSQL simultâneas, a emissão retornou o mesmo QR vigente e o código expirado continuou expirado. [Saída das suítes](sql.txt) |
| Build da candidata em loopback com RPCs reais da publicação, Chrome anônimo (build combinado com `03ef9da1`) | Os quatro RPCs de leitura responderam 200. A ficha externa, recarga, interior do Pavilhão 13, detalhe do módulo, retorno e Lista com 277 itens passaram. Os contadores de visitas foram interceptados e o relatório guarda apenas nomes das operações e seus resultados. [Verificação integrada](live-candidate.json) |
| Serviço publicado, Chrome anônimo, 7 de dezembro de 2026 às 21h18, horário de Brasília | O arquivo de entrada observado foi `/assets/index-D3QXaAcC.js`. A Lista mostrou 277 espaços externos. Ficha, link direto para a Lista do Pavilhão 13 com 104 espaços e retorno funcionaram. A versão Git da publicação não é exposta pelo HTML. [Requisições e contagens](public-published.json) |

As contagens do ensaio correspondem ao fixture e ao horário da leitura do ambiente publicado. Nenhuma delas determina acesso no aplicativo.

## Prontidão pública

Na primeira candidata, o canvas confirmava controles e quadros preparados dentro da mesma tentativa. A página pública só verificava essa transição no evento periódico de saúde ou em uma consulta de 500 ms. Em cinco aberturas frias, a diferença entre a marca interativa do renderer e a liberação da rota variou de 150 a 182 ms. Nas cinco quentes, variou de 224 a 237 ms. A revisão `03ef9da1` passou a avisar a página no próprio quadro que satisfaz os critérios. O evento vem do canvas que pertence àquela página. A página relê a saúde do canvas e a prontidão da tentativa atual. Os testes cobrem a consulta de fallback, eventuais sinais de outro canvas, perda do contexto e restauração. [Intervalos observados](preparacao-publica.json)

## Diagnóstico de CPU isolado

A preparação dos 44 rótulos territoriais percorre contornos para posicionar nomes de ruas e quadras. A base testava pertinência e distância separadamente e calculava uma raiz por aresta. A candidata acumula a distância ao quadrado e a paridade de cruzamentos na mesma passagem e aplica a raiz ao mínimo. Uma âncora oficial válida também dispensa a busca de um ponto alternativo por subdivisão. Dez execuções alternadas em Node 24.22.3 deram medianas de **14,04 ms na base e 7,46 ms na candidata**. O ensaio conferiu o mesmo identificador, ponto e folga em todos os rótulos, com tolerância de 10⁻⁸. A comparação de limite, furos, obstáculos e orientações do contorno fica em `soldLotPresentation.test.ts`. [Amostras](anchors-cpu.json)

Na ordenação da Lista e da navegação por teclado, reutilizar o mesmo comparador numérico `pt-BR` levou a mediana das duas ordenações de 3,58 a 0,19 ms para os 264 registros externos sintéticos, em 20 execuções de cada versão. As sequências de UUIDs coincidiram. A inicialização única de Intl fica fora dessa janela de ordenação. Os dois ensaios de CPU medem trechos isolados. [Amostras de ordenação](ordering-cpu.json)

## Reprodução

1. Compilar as revisões com Vite em modo de produção e `VITE_COMMERCIAL_MAP_DIAGNOSTICS=true`. Gerar um único arquivo com `vite-node scripts/public-park/fixtures.ts /tmp/park-fixture.json`.
2. Servir as duas saídas com `node scripts/public-park/preview.cjs DIST /tmp/park-fixture.json PORTA`. Os servidores escutam em loopback e o Chrome resolve o host público localmente.
3. Executar `node scripts/public-park/review-series.cjs PORTA_BASE PORTA_CANDIDATA /tmp/serie.json 10` para alternar as revisões. Executar `node scripts/public-park/render-review.cjs PORTA DIRETORIO` separadamente para as imagens. Na candidata, `PARK_VIDEO=1` grava o percurso e `PARK_REVIEW_REVISION=1` exercita uma mudança de disponibilidade na fixture.
4. Para conferir a publicação real com os recursos da candidata local, executar `node scripts/public-park/publication-review.cjs PORTA /tmp/integracao.json`. Esse ensaio permite apenas a leitura através da projeção anônima e intercepta o contador de visitas. O relatório guarda resultados e nomes de RPCs sem conteúdo cadastral.
5. Rodar `scripts/public-park/e2e.cjs`, `dedicated-parity.cjs` e `memory-cycles.cjs` com Node. `PARK_TEST_OUTPUT` permite separar as saídas da homologação anterior. Para reproduzir o ensaio de CPU, usar `node scripts/commercial-map-performance/territorial-labels-cpu.cjs WORKTREE_BASE WORKTREE_CANDIDATA /tmp/ancoras.json`.
