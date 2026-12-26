# FENASOJA 2028 · Desempenho e integração

## Comparação da base com a candidata

Em cada par, o valor à esquerda é o da base `0a557635` e o da direita é o da candidata. As prévias Nitro carregaram `index-DR3CLmcj.js` e `index-B_g_x_Ry.js`, respectivamente. Os ajustes finais de posição do feixe de B8 e transição de câmera do foguete são posteriores à compilação medida. Os [resultados completos](performance.json) incluem resoluções, tempos, poses de câmera e contagens por superfície.

**Navegação.** Na candidata, os seis percursos terminaram perto de 60 FPS, com P95 de até 17,9 ms. No Detalhado e no Parque Completo, o renderizador fez 18 chamadas a menos por quadro. No Suave móvel e no Parque móvel, a redução foi de 19. O número de texturas permaneceu igual em todos os percursos. O aumento de triângulos ficou entre 0,6% e 2,5%, e o de memória gráfica estimada entre 0,6 e 1,7 MiB.

**Abertura.** A mediana da Gestão caiu 36 ms no desktop e 60 ms no perfil móvel. O Parque Completo levou 32 ms a mais no desktop e manteve o tempo no perfil móvel. Na Infraestrutura, a primeira abertura levou 36 ms a mais. O aumento de dados transferidos até a interação ficou abaixo de 1% nas seis rotas medidas. As amostras são locais e pequenas. O ganho mais consistente entre cenários foi a redução de chamadas de desenho.

### Nova passagem com o código final

A [rodada de verificação](verificacao-final.json) foi feita na revisão de aplicação `9d150ccf`, com a mesma instrumentação de diagnóstico, após os ajustes de B8 e do voo. Os seis percursos de 180 intervalos deram 60 FPS médios. A pior janela de 30 intervalos marcou 59,4 FPS no Ultra. O P95 variou de 17,4 a 18,1 ms. As chamadas por quadro se mantiveram em 709 na Gestão, 689 no Parque, 353 no Suave móvel, 324 no Parque móvel, 817 no Ultra e 1.010 na Exporural. A maquete da Gastronomia registrou 1.361 chamadas. Esta passagem adicional corresponde a uma navegação por cenário e não altera as medianas do ensaio pareado.

A compilação de distribuição omite os contadores de diagnóstico de percurso. Nessa compilação foram repetidos os ensaios de abertura com `ARCHITECTURE_OPENING_ONLY=1`, as 12 vistas de conferência, a renderização fixa e os voos públicos em tela ampla e estreita.

### Abertura em milissegundos · mediana de três navegações

| Superfície | Interface | 1º desenho | Cena preparada | Interativa | Shaders diretos | Bytes até interativa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gestão · Detalhado | 559 → 540 | 2.414 → 2.384 | 2.464 → 2.423 | 2.573 → 2.537 | 317 → 340 | 2.976.671 → 2.989.778 |
| Parque Completo | 743 → 753 | 1.840 → 1.877 | 1.872 → 1.905 | 1.874 → 1.906 | 269 → 288 | 4.832.893 → 4.868.132 |
| Gestão · Suave móvel | 552 → 549 | 2.393 → 2.348 | 2.433 → 2.389 | 2.583 → 2.523 | 312 → 320 | 2.976.677 → 2.989.784 |
| Parque móvel | 735 → 731 | 1.802 → 1.804 | 1.844 → 1.844 | 1.845 → 1.845 | 241 → 243 | 4.832.893 → 4.868.132 |
| Link Exporural | 608 → 577 | 1.832 → 1.806 | 1.869 → 1.845 | 1.869 → 1.846 | 207 → 204 | 6.593.165 → 6.628.413 |
| Link Pavilhão 13 | 596 → 574 | 1.338 → 1.319 | 1.383 → 1.365 | 1.384 → 1.366 | 32 → 34 | 5.653.590 → 5.688.838 |

### Aproximação e rotação

| Superfície | FPS médios | Pior janela de 30 quadros (FPS) | P95 (ms) | Chamadas | Triângulos |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gestão · Detalhado | 60 → 60 | 59,8 → 59,8 | 17,6 → 17,5 | 727 → 709 | 811.586 → 824.654 |
| Parque Completo | 60 → 60 | 59,9 → 59,7 | 17,5 → 17,5 | 707 → 689 | 648.773 → 663.674 |
| Gestão · Suave móvel | 60,1 → 60 | 59,7 → 59,5 | 18 → 17,8 | 372 → 353 | 589.958 → 600.061 |
| Parque móvel | 57,8 → 60 | 47,6 → 59,9 | 17,5 → 17,5 | 343 → 324 | 454.954 → 463.927 |
| Gestão · Ultra | 58,2 → 60 | 51,3 → 59,4 | 31,3 → 17,9 | 835 → 817 | 2.188.968 → 2.201.685 |
| Link Exporural | 60 → 60,1 | 59,8 → 59,6 | 16,9 → 17,5 | 1.018 → 1.010 | 427.475 → 438.345 |

### Recursos após o percurso

| Superfície | Geometrias | Materiais | Texturas | Programas | GPU estimada (MiB) | Heap JS (MiB) | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gestão · Detalhado | 656 → 662 | 775 → 768 | 145 → 145 | 300 → 317 | 91,5 → 92,7 | 99 → 97,2 | 4.117.827 → 4.130.936 |
| Parque Completo | 635 → 641 | 741 → 734 | 115 → 115 | 169 → 177 | 89,6 → 90,7 | 74,5 → 74,1 | 5.363.840 → 5.399.079 |
| Gestão · Suave móvel | 641 → 647 | 775 → 768 | 115 → 115 | 291 → 308 | 91,3 → 92,4 | 103,9 → 111,5 | 4.117.833 → 4.130.942 |
| Parque móvel | 624 → 630 | 741 → 734 | 114 → 114 | 158 → 166 | 89,3 → 90,4 | 78,6 → 96,2 | 5.363.840 → 5.399.079 |
| Gestão · Ultra | 871 → 875 | 795 → 783 | 169 → 169 | 342 → 359 | 164 → 165,7 | 138,9 → 120,2 | 12.235.861 → 12.248.210 |
| Link Exporural | 908 → 925 | 1.040 → 1.042 | 98 → 98 | 133 → 142 | 77 → 77,6 | 86,2 → 74,6 | 6.838.094 → 6.873.342 |

**Memória móvel.** O heap do Parque móvel antes da coleta aumentou 17,6 MiB na série principal. Em uma repetição separada, a diferença bruta reapareceu (79,2 → 95,8 MiB). Após coleta explícita pelo Chrome, o uso ficou em 49,9 → 49,8 MiB. Na Gestão móvel, a coleta levou a 65,6 → 66,6 MiB. O pico observado no parque não persistiu nessa amostra. Esse ensaio não mede vazamentos em sessões prolongadas.

### Pavilhão 8 no parque público

| Superfície | Entrada (ms) | Retorno (ms) | Geometrias na volta | Texturas na volta | Programas na volta |
| --- | ---: | ---: | ---: | ---: | ---: |
| Parque Completo | 108 → 108 | 87 → 86 | 634 → 640 | 115 → 115 | 176 → 184 |
| Parque móvel | 585 → 578 | 56 → 78 | 623 → 629 | 114 → 114 | 158 → 166 |

O teste acionou a entrada do Pavilhão 8 e o botão de retorno. A verificação exige o mesmo canvas e nenhuma perda de contexto. As posições e os alvos coincidiram antes e depois do ciclo, nas duas revisões. O retorno no perfil móvel levou 22 ms a mais.

### Infraestrutura

| Cache | Interativa (ms) | Busca (ms) | FPS | P95 (ms) | Chamadas | Triângulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| fria | 2.627 → 2.663 | 32 → 33 | 60 → 60 | 17,6 → 17,3 | 872 → 853 | 800.248 → 812.428 |
| quente | 1.934 → 1.953 | 33 → 32 | 60 → 60 | 17,5 → 17,5 | 872 → 853 | 800.248 → 812.428 |

O teste da Infraestrutura abre a rota da comissão com a planta 2026.4, acessa as camadas, escolhe **Somente base**, percorre um arco de 0,24 rad em 1,8 s e abre a busca. A janela mede 1366 × 768 px. O procedimento usa PostgreSQL 17.6 e PostgREST 14.1 em loopback e verifica 22 relações externas ao final.

### Gastronomia

A maquete fixa recebeu cinco marcadores de teste em B3, B10, B11, C1 e B28. O quadro de 960 × 724 px registrou 1.380 → 1.361 chamadas, 724.277 → 736.457 triângulos e levou 2.484 → 2.481 ms da criação do iframe à primeira resposta de renderização. O ensaio usa o renderizador real e o protocolo da maquete em um hospedeiro local. A consulta autenticada e os controles do painel ficam fora desta medição.

[Maquete anterior](gastronomia-antes.png) · [Maquete revisada](gastronomia-depois.png). As duas imagens usam a mesma câmera ortográfica, com 38 estruturas reconhecidas. O ensaio projeta cada posição no plano da planta e verifica o retângulo cadastral do edifício correspondente. A nova cumeeira de B11 deslocou a projeção do ponto 1,96 px para a esquerda. Em C1, o deslocamento foi de 3,85 px para a esquerda e 0,02 px para baixo. Os outros três pontos mantiveram a projeção anterior. As capturas apresentam a camada 3D usada pelo painel, antes da sobreposição dos botões de seleção.

### Integridade dos links públicos

As dez áreas de teste abriram o canvas e a lista. Os textos de todas as listas e da primeira ficha de cada área produziram os mesmos hashes nas duas versões. A comparação cobre 1.409 itens sintéticos no total, distribuídos entre os pavilhões 1, 3, 5, 8, 12, 13 e 14, Exporural, Indústria, Comércio e Serviços e Espaço do Automóvel.

O [catálogo de rotas](../../../src/features/commercial-map/public/publicAreaRegistry.ts) contém uma rota dedicada para o Pavilhão 7 (B10). A [lista aprovada para a página inicial](../../../drizzle/migrations/0059_public_map_directory.sql) exclui B10. Em 26/12/2026, a consulta pública de leitura `public_map_directory?select=slug` respondeu HTTP 200 com os dez destinos acima. Essa consulta não informa se existe um link de acesso direto fora do diretório.

Testei a rota de B10 separadamente em loopback com o token sintético do simulador. Os 57 itens e a primeira ficha tiveram textos idênticos entre revisões. Nenhum link real foi criado, alterado ou revogado.

### Seleção de módulos e continuidade na Gestão

| Pavilhão | Identificador | Módulo aberto | Entrada (ms) | Volta (ms) |
| --- | --- | --- | ---: | ---: |
| 7 | B10 | 22 → 22 | 669 → 131 | 181 → 137 |
| 13 | B5 | 34 → 34 | 158 → 126 | 152 → 134 |
| 12 | B3 | 145 → 145 | 146 → 139 | 197 → 162 |
| 8 | B4 | 85 → 85 | 138 → 123 | 133 → 125 |
| 3 | B6 | 90 → 90 | 112 → 120 | 122 → 161 |

O teste buscou cada pavilhão pelo código, acionou a entrada, clicou em um módulo projetado na tela, fechou a ficha e voltou para a mesma câmera. O tempo de entrada termina ao aparecer o controle de retorno. O de volta exige o fim da transição e a recuperação do enquadramento. A série começa pelo Pavilhão 7 durante a preparação progressiva das camadas secundárias. Isso limita a comparação de tempos e de recursos entre os ciclos, principalmente na primeira entrada. O ensaio do Pavilhão 3 registrou mais 8 ms na entrada e 39 ms na volta. As cinco seleções abriram os mesmos módulos, com posição e alvo restaurados sem desvio. Os retornos conservaram a identidade de câmera e cena.

A perda de contexto WebGL induzida após os cinco ciclos foi recuperada. Em outra sessão do Chrome, com toque emulado a 390 × 844 px e DPR solicitado de 2, o gesto de pinça alterou a câmera e a mudança para 844 × 390 px preservou a cena. Os ensaios de continuidade não registraram tentativas de escrita nem erros de página.

## Condições do ensaio

- Chrome 159.0.8154.113, Apple M5, macOS, ANGLE Metal, Playwright 1.62.1. Janela de 1440 × 900 px ou 390 × 844 px com toque emulado. DPR solicitado de 1. O controlador adaptativo continua ativo. O ensaio móvel usa a GPU do computador e não mede um aparelho físico.
- Compilação local de produção com diagnóstico, sem limite artificial de banda. Cada navegação abre um perfil novo. As aberturas da Gestão e das rotas públicas combinam a medição completa e duas repetições em ordem inversa entre si. A série principal usa um percurso de câmera por cenário e versão. Os ciclos de pavilhão são testes funcionais na mesma sessão. As medições de Infraestrutura e Gastronomia usam uma amostra por condição e versão. As respostas comerciais e públicas são sintéticas, com os mesmos inventários das duas versões. Os tempos refletem a máquina compartilhada, a preparação dos shaders e os caches do sistema. Diferenças pequenas de abertura não demonstram ganho ou regressão de forma isolada.
- **Interface** registra o primeiro elemento da tela de mapa. **1º desenho** usa a marca `first-draw` da aplicação. **Cena preparada** exige o sinal de canvas pronto. **Interativa** exige controles ativos, visibilidade e retirada do carregador. Os tempos contam a partir da navegação do documento. **Shaders diretos** é a duração de `compile-direct`, que inclui espera assíncrona. A ativação de Ultra ocorre pelo seletor depois da abertura no Detalhado, por isso só o percurso e os recursos em uso têm uma linha de Ultra.
- O trajeto de 180 intervalos aplica uma rotação de 0,95 rad e aproximação de 110 para 15,95 unidades na direção do conjunto de pavilhões, com 15 quadros prévios e iluminação do próprio mapa. As medidas contam submissões ao destino de tela. O P95 usa os intervalos entre elas. O mínimo sustentado usa a janela móvel de 30 intervalos mais lenta. Chamadas e triângulos são as medianas dos contadores do Three.js, com as passagens intermediárias. A maquete fixa acumula as passagens até o primeiro quadro, pois o passe final isolado desenha um triângulo de composição.
- O heap JS vem de `Runtime.getHeapUsage` após o movimento, sem forçar coleta. O tamanho em bytes soma eventos CDP `Network.loadingFinished` até a marca indicada. O proxy público e o transporte da Gestão são distintos, por isso só cabe comparar a mesma rota entre versões. Materiais são as instâncias únicas na cena. A estimativa de memória gráfica soma buffers de atributos e índices distintos e imagens ligadas a materiais e uniforms, com quatro bytes por pixel e fator 4/3 para mipmaps. Não cobre o driver, alvos de renderização nem todas as variações de formato e compressão.

## Reprodução

Use Node 24, Bun, Playwright disponível na resolução de módulos do Node e Chrome estável. Gere os inventários uma vez na base e preserve os mesmos JSONs. O servidor de respostas públicas atende as duas versões na porta 4801. Cada prévia Nitro precisa de uma pasta de compilação própria.

```sh
export QA="$(mktemp -d)"
bun scripts/commercial-map-performance/review-inventory.ts "$QA/g.json"
bun scripts/public-park/fixtures.ts "$QA/p.json"
VITE_COMMERCIAL_MAP_DIAGNOSTICS=true bun run build
node scripts/public-park/preview.cjs .output/public "$QA/p.json" 4801 &
bun run preview --host 127.0.0.1 --port 4800 --strictPort &
```

Execute o script da candidata em ambas as revisões. Para a segunda, use 4802 no comando de prévia e em `PARK_PREVIEW_PORT`, mantendo o serviço de respostas em 4801 e um arquivo de saída separado.

```sh
PARK_PREVIEW_PORT=4800 PARK_CANDIDATE_PORT=4801 \
  node scripts/commercial-map-performance/architecture-review.cjs "$QA" "$QA/base.json"
PARK_PREVIEW_PORT=4800 PARK_CANDIDATE_PORT=4801 ARCHITECTURE_OPENING_ONLY=1 \
  node scripts/commercial-map-performance/architecture-review.cjs "$QA" "$QA/boots-base.json" \
  park detail park-mobile fluidity-mobile exporural pavilhao-13 \
  pavilhao-13 exporural fluidity-mobile park-mobile detail park
```

Para repetir o ensaio de memória móvel em separado, registre `heapMiB` e `retainedMiB`, coletados antes e depois de `HeapProfiler.collectGarbage`. Repita nas duas prévias.

```sh
PARK_PREVIEW_PORT=4800 PARK_CANDIDATE_PORT=4801 ARCHITECTURE_GC=1 \
  node scripts/commercial-map-performance/architecture-review.cjs "$QA" "$QA/gc-base.json" park-mobile fluidity-mobile
```

Para Infraestrutura, siga o [protocolo PostgreSQL isolado](../../infraestrutura-2028/DESEMPENHO.md) com `INFRA_PERF_DEVICES=desktop`, `INFRA_PERF_TESTS=infra`, `INFRA_PERF_RUNS=1`, `INFRA_NAV_INVENTORY="$QA/g.json"` e `INFRA_TEST_PORT` da prévia. A migração de conferência 0077 já exige a planta. Em cópia descartável de `scripts/infraestrutura/local-db.mjs`, mova a instalação da planta privada para dentro do laço, antes de aplicar 0077. O ensaio usa o mesmo script de banco em ambas as prévias. O pacote privado permanece fora do repositório.

Para os ciclos de seleção, retorno e recuperação, troque a porta e o diretório de saída entre as revisões.

```sh
S=scripts/commercial-map-performance/management-continuity.cjs
MAP_REVIEW_CASES='pavilhao-B10-1$|pavilhao-B5-2$|pavilhao-B3-3$|pavilhao-B4-10$|pavilhao-B6-11$|perda-de-contexto' \
  node "$S" 4800 "$QA/g.json" "$QA/ciclos-base"
MAP_REVIEW_CASES=gesto-e-rotacao node "$S" 4800 "$QA/g.json" "$QA/ciclos-base" touch
```

Para verificar escopos e fichas, registre os resultados das duas prévias e compare a propriedade `scope` de cada destino. Ela contém a contagem e os hashes SHA-256 do texto integral da lista e da primeira ficha.

```sh
PARK_PREVIEW_PORT=4800 PARK_CANDIDATE_PORT=4801 ARCHITECTURE_LINKS=1 \
  node scripts/commercial-map-performance/architecture-review.cjs "$QA" "$QA/links-base.json"
PARK_PREVIEW_PORT=4800 PARK_CANDIDATE_PORT=4801 ARCHITECTURE_LINKS=1 \
  node scripts/commercial-map-performance/architecture-review.cjs "$QA" "$QA/direct-base.json" pavilhao-7
```
