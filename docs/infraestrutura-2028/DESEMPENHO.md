# Desempenho da Infraestrutura

Ensaios locais de 23/12/2026. As tabelas separam a comparação das duas cenas na mesma área e a navegação normal da Infraestrutura com as camadas de operação. Para avaliar as mudanças na abertura do mapa, consulte a [antecipação do renderizador](#abertura-da-tela-de-operação) e a [preparação da rede viária e das folhas](#comparação-com-as-mesmas-camadas-de-operação).

**Resultado da versão com vias e folhas.** A abertura ficou em até 5 s em 25 de 30 ensaios na tela de operação. O desktop e o WebKit emulado cumpriram a meta nesta série. No Android com CPU 4× mais lenta a mediana fria ficou em 5,34 s e a quente em 4,42 s. O ensaio preservou a qualidade da cena. As cinco vistas comparadas com a Gestão ficaram idênticas. Ainda é necessário testar em aparelhos físicos e na rede da feira.

No [ensaio de telas sem 3D](#painel-fila-e-formulário-após-a-antecipação), 59 de 60 aberturas de painel e fila ficaram em até 2,5 s. Uma carga fria da fila no Android levou 2,544 s. A resposta ao toque e a atualização da fila ficaram dentro das metas de 200 ms e 3 s. As tabelas registram a compilação usada em cada etapa.

## Como reproduzir

Use um diretório de ensaio com o build Nitro da revisão escolhida. Faça o build e inicie a prévia em um terminal. A verificação recusa o servidor Vite de desenvolvimento.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4598 --strictPort
```

Em outro terminal, configure `INFRA_TEST_SOCKET` com o diretório privado do PostgreSQL de ensaio na porta 55531, `POSTGREST_BIN` e, quando necessário, `PQ_LIB`. Use Playwright com Chrome e WebKit instalados. O ensaio usa um banco novo por processo. Não conecte o ensaio a uma base de operação.

```sh
# Prepare o pacote privado conforme MAPA.md em uma pasta protegida.
export INFRA_PRIVATE_PLAN="$T/private-input"
export INFRA_TEST_PORT=4598
export INFRA_NAV_INVENTORY="$TMPDIR/inventory-infra.json"
bun scripts/commercial-map-performance/review-inventory.ts "$INFRA_NAV_INVENTORY"
export INFRA_PERF_RUNS=5 INFRA_PERF_DEVICES=desktop,iphone,android
export INFRA_PERF_TESTS=painel,fila,formulario
INFRA_EVIDENCE="$TMPDIR/infra-fluxos" node scripts/infraestrutura/performance.mjs
export INFRA_PERF_TESTS=gestao,infra
INFRA_EVIDENCE="$TMPDIR/infra-mapas" node scripts/infraestrutura/performance.mjs
INFRA_PERF_DEVICES=desktop INFRA_PERF_TESTS=continuidade INFRA_PERF_HEAP=1 \
  INFRA_EVIDENCE="$TMPDIR/infra-ciclos" node scripts/infraestrutura/performance.mjs
INFRA_EVIDENCE="$TMPDIR/infra-volume" node scripts/infraestrutura/performance-queue.mjs
node scripts/infraestrutura/performance-resources.mjs
```

O ensaio de navegador gera `desempenho.json` em cada pasta indicada. O arquivo contém amostras individuais, versão do navegador, resolução, tempos das consultas, resumo dos resultados, desvios, conferência dos pares de mapas e verificação das 22 relações externas monitoradas. Um erro funcional interrompe o par afetado e faz o processo devolver falha. Uma meta excedida permanece na série. Para um ensaio curto, use `INFRA_PERF_RUNS=1`. Os perfis complementares `iphone390`, `tablet` e `tv` cobrem 390 × 844, 768 × 1024 e 1920 × 1080. A opção `INFRA_PERF_HEAP=1` agrega o tamanho e a contagem dos objetos por categoria do V8 no segundo e no décimo fechamento. As capturas são analisadas em memória. Apenas os totais são gravados.

### Comparar uma mudança de carregamento

Para isolar o momento em que o navegador busca o módulo 3D, faça dois builds da mesma revisão em diretórios independentes. Mantenha no primeiro a importação sob demanda ao montar a cena e no segundo inicie a importação enquanto a consulta do parque está em curso. Sirva as prévias em portas distintas. Mantenha as variáveis de banco e inventário acima.

```sh
INFRA_CONTROL_PORT=4602 INFRA_TEST_PORT=4603 INFRA_PERF_RUNS=5 \
  INFRA_PERF_DEVICES=desktop,iphone,android INFRA_EVIDENCE="$TMPDIR/infra-abertura" \
  node scripts/infraestrutura/performance-startup.mjs
```

`abertura.json` contém os dois identificadores de build, as medições, os tempos de recurso disponíveis e o resumo de cada variante. As versões alternam a primeira posição em cada par. A comparação usa a rota normal da Infraestrutura e mantém o tamanho original da tela e as camadas iniciais. O relógio para quando o mapa está navegável. A série de câmera e a medição de interação seguem separadas.

Para separar as fases de abertura do parque na mesma compilação de produção, use as marcas nativas do navegador. Grave a saída em outra pasta para preservar a comparação anterior.

```sh
INFRA_TEST_PORT=4603 INFRA_PERF_DIAGNOSTICS=1 INFRA_PERF_RUNS=5 \
  INFRA_PERF_DEVICES=iphone,android INFRA_EVIDENCE="$TMPDIR/infra-fases" \
  node scripts/infraestrutura/performance-startup.mjs
```

A opção registra a primeira ocorrência de cada marco até a liberação dos controles, as durações e, quando o navegador oferece suporte, as tarefas longas. O tempo de uma fase pode coincidir com o de outra. A soma direta não equivale à duração da navegação.

Para localizar as funções em execução durante a montagem da cena, repita o diagnóstico com o amostrador de CPU do Chrome em uma rodada separada. A coleta acrescenta trabalho ao navegador. O relatório guarda as contagens agregadas por arquivo e as 25 posições mais frequentes do código compilado entre `critical-scene:start` e `critical-scene:end`. Os nomes e as posições valem para o build medido.

```sh
INFRA_TEST_PORT=4603 INFRA_PERF_DIAGNOSTICS=1 INFRA_PERF_CPU_PROFILE=1 \
  INFRA_PERF_RUNS=1 INFRA_PERF_DEVICES=android INFRA_EVIDENCE="$TMPDIR/infra-cpu" \
  node scripts/infraestrutura/performance-startup.mjs
```

## Condições e interpretação

- Máquina compartilhada, Apple M5, macOS, acesso HTTP local estável, sem limitação de rede. Chrome 159.0.8154.113 e WebKit 26.5, ambos sem janela. Desktop com 1366 × 768 e DPR 1. iPhone emulado no WebKit com 375 × 812 e DPR 3. Android emulado no Chrome com 360 × 800, DPR 2,75 e CPU com desaceleração de 4× via CDP. A GPU permanece a do computador. A medição em aparelhos físicos, Safari no iOS e rede do parque continua pendente.
- PostgreSQL 17.6 e PostgREST 16.8. Contas, permissões institucionais e sessão do portal são de ensaio. As RPCs da Infraestrutura passam pelo PostgREST, políticas e funções versionadas, com cinco protocolos na fila. Gestão usa o inventário local paginado e leituras simuladas dos demais serviços. A comparação de Gestão cobre a tela e a renderização. Para estimar a diferença de custo dos servidores em produção seria necessário medir os dois serviços reais.
- Cada rodada fria inicia um processo de navegador e um perfil limpo. A rodada quente abre a mesma URL pelo mesmo perfil após passar por uma página vazia. O HTTP usa a regra de cache de `/assets/*` do build. A API retorna `no-store`. O proxy local evita a interceptação do Playwright que desativa o cache. A ordem dos cenários alterna a cada rodada. O servidor da prévia, o banco e o sistema operacional continuam ativos.
- O tempo de abertura começa na navegação do documento. O painel precisa exibir os contadores e o próximo atendimento. A fila precisa mostrar pelo menos uma demanda selecionável. O formulário precisa apresentar as opções de serviço. O mapa precisa apresentar um quadro preparado pelo renderizador, com controles habilitados e sem o carregador. O tempo das RPCs cobre o percurso entre o adaptador local e o PostgREST, inclusive a leitura da resposta. As consultas podem ocorrer em paralelo.
- O toque começa no evento de ponteiro enviado pelo navegador. No desktop, a ação usa o mouse. Medimos até o quadro posterior à aparição do formulário de nova demanda, à seleção do serviço ou à ativação da busca do mapa. A atualização da fila parte do fim da transação independente de enfileiramento e exige o protocolo correto com o estado **Na fila** na lista, sem recarga ou invalidação forçada. As medidas por quadro são aproximações do momento de exibição. Não incluem latência do painel físico.
- Para os mapas, o ensaio de comparação iguala a área do canvas à janela. Usa a planta de referência `2026.4` com 1.634 entidades e 1.521 lotes. O inventário de Gestão usa todos os lotes disponíveis. As camadas de marcação operacional de Infraestrutura começam desligadas. Em Infraestrutura medimos a abertura de **Camadas** assim que a cena permite interação e acionamos **Somente base**, para usar a mesma rede da Gestão no movimento de câmera. O script preserva a política adaptativa original e a aparência `warm-natural`. Registra separadamente o instante em que a textura final do solo fica pronta. Depois executa um arco de câmera de 0,24 rad em 1,8 s, com alvo em (0, 0, −13), posição inicial (2, 123, 108) e campo de visão de 38°. Compara resolução efetiva, câmera, níveis de qualidade e pós-processamento nos dois extremos do movimento.
- FPS é a taxa de envios do renderizador ao destino de tela durante o arco. Os tempos de quadro são os intervalos entre esses envios. A contagem de chamadas por quadro soma também as passagens intermediárias. A taxa física de atualização do monitor e o consumo da GPU não foram medidos. O Chrome informa via CDP o heap JavaScript em MiB ao fim do arco. Essa leitura inclui alocações ainda não coletadas e pode refletir navegações anteriores do mesmo processo. No WebKit registramos as contagens de geometrias e texturas do Three.js.
- O teste de continuidade conserva as dimensões e as camadas da tela normal. Só nesta verificação forçamos a coleta de lixo antes de contar os objetos. O ensaio de dois renderizadores simultâneos no Chrome compila o utilitário de produção em memória e compara os pixels e os eventos de descarte com objetos compartilhados.

## Painel, fila e formulário antes da antecipação

Build local `index-B0v9qW0c.js`, 90 navegações. Cada par numérico apresenta **mediana/pior** de cinco amostras em milissegundos. Nas colunas de RPC usamos a consulta mais demorada por navegação. As colunas de fila medem a propagação de um novo chamado até a central.

| Perfil | Tela | Abertura fria | Quente | Toque frio | Quente | Fila fria | Quente | RPC fria | Quente |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Painel | 1506/1747 | 1016/1024 | 36/40 | 32/34 | — | — | 23/36 | 24/26 |
| Desktop | Fila | 1465/1492 | 1022/1032 | 34/36 | 32/34 | 1800/1812 | 1815/1835 | 5/6 | 6/16 |
| Desktop | Formulário | 655/1085 | 357/360 | 32/35 | 33/34 | — | — | 2/3 | 3/8 |
| iPhone | Painel | 1505/2087 | 1055/1065 | 49/51 | 37/39 | — | — | 18/31 | 16/19 |
| iPhone | Fila | 1467/1587 | 1071/1081 | 43/46 | 31/34 | 1789/1792 | 1799/1815 | 4/7 | 6/8 |
| iPhone | Formulário | 646/1087 | 375/376 | 31/31 | 31/32 | — | — | 1/2 | 2/3 |
| Android | Painel | 1644/2761 | 1166/1198 | 75/87 | 55/60 | — | — | 11/14 | 12/13 |
| Android | Fila | 1644/1797 | 1165/1193 | 68/70 | 53/61 | 1729/1736 | 1759/1765 | 4/5 | 3/4 |
| Android | Formulário | 748/865 | 400/414 | 46/47 | 47/49 | — | — | 1/2 | 1/1 |

**59 de 60** aberturas de painel ou fila ficaram em até 2,5 s. No Android, a quarta abertura fria do painel levou 2.761 ms. O primeiro byte veio em 3 ms, a primeira pintura de conteúdo em 1.484 ms e a maior RPC levou 11 ms. Essas medidas não isolam a causa do desvio. As 90 respostas ao toque ficaram em até 87 ms e as 30 atualizações de fila em até 1.835 ms.

Até o primeiro estado utilizável, a carga fria de JavaScript somou 611.216 bytes em 228 respostas no painel, 634.486 em 240 na fila e 327.377 em 73 no formulário. O navegador reutilizou os arquivos de JavaScript em todas as aberturas quentes. Não houve canvas do parque nem requisição aos módulos 3D monitorados nessas telas.

Um ensaio complementar no build `index-CWyZDk8G.js` verificou as três telas em 390 × 844, 768 × 1024 e 1920 × 1080. Houve uma abertura fria e uma quente em cada combinação, sem transbordamento horizontal. No tablet, o painel quente levou 3.274 ms e a fila fria 2.740 ms. A máquina estava sob carga concorrente durante esse ensaio. Os dois desvios ficam registrados fora da série principal.

## Painel, fila e formulário após a antecipação

Na compilação adotada, `index-DHqqjBeX.js`, repetimos as 90 aberturas. A tabela apresenta **mediana/pior em ms** para cinco amostras de cada grupo, nas mesmas condições de navegação do primeiro ensaio. Estas medições verificam os limites da versão escolhida e o isolamento do 3D. Outras alterações na aplicação ocorreram entre os dois ensaios dessas telas. A comparação isolada da antecipação está na seção de abertura da tela de operação.

| Perfil | Tela | Abertura fria | Quente | Toque frio | Quente | Fila fria | Quente | RPC fria | Quente |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Painel | 1609/1661 | 1040/1055 | 58/63 | 32/33 | — | — | 26/37 | 19/26 |
| Desktop | Fila | 1575/1660 | 1049/1053 | 61/63 | 32/33 | 1761/1768 | 1810/1817 | 6/6 | 5/6 |
| Desktop | Formulário | 693/810 | 370/373 | 47/49 | 31/33 | — | — | 2/4 | 3/4 |
| iPhone | Painel | 1618/1686 | 1125/1128 | 70/84 | 58/59 | — | — | 26/26 | 26/26 |
| iPhone | Fila | 1631/1732 | 1104/1119 | 68/86 | 44/46 | 1744/1764 | 1779/1792 | 5/6 | 6/6 |
| iPhone | Formulário | 673/720 | 390/405 | 30/32 | 32/33 | — | — | 2/2 | 2/2 |
| Android | Painel | 2201/2461 | 1551/1857 | 144/179 | 100/133 | — | — | 26/32 | 24/313 |
| Android | Fila | 2173/2544 | 1443/1809 | 125/138 | 94/117 | 1570/1578 | 1561/1655 | 10/69 | 7/9 |
| Android | Formulário | 973/1251 | 466/562 | 44/45 | 44/46 | — | — | 2/3 | 2/3 |

As 30 aberturas do painel e 29 das 30 da fila ficaram em até 2,5 s. A quinta abertura fria da fila no Android levou 2.544 ms, com primeiro byte em 41 ms, primeira pintura de conteúdo em 544 ms e maior RPC em 10 ms. As 90 interações responderam em até 179 ms. As 30 mudanças de fila apareceram em até 1.817 ms.

O ensaio verificou novamente as requisições aos módulos 3D e a ausência de canvas do mapa. Em carga fria, o painel recebeu 613.239 bytes de JavaScript em 230 respostas, a fila 636.707 em 243 e o formulário 327.636 em 73. Nenhuma das três telas antecipou o renderizador. Em carga quente, todas reutilizaram o JavaScript.

## Fila com volume de ensaio

O script `performance-queue.mjs` prepara um banco descartável com 2.500 chamados, 2.500 contatos, 2.500 entradas de fila e 2.000 visitas encerradas. A carga em lote serve apenas para povoar a base. A conta da central lê a RPC `public.infra_read` pelo socket PostgreSQL de ensaio. Cinco páginas consecutivas de 20 chamados preservaram a ordem por prioridade e sequência, o total de 500 chamados na fila e o resultado de cada busca pelo protocolo.

| Operação | Mediana em ms | Pior em ms |
| --- | ---: | ---: |
| Página da central com contagens | 115,31 | 122,79 |
| Consulta da revisão | 1,08 | 2,94 |
| Busca pelo protocolo | 4,94 | 7,15 |

O arquivo `fila-volume.json` inclui as cinco amostras e dois planos `EXPLAIN (ANALYZE, BUFFERS)`. A ordenação isolada dos primeiros 20 registros ativos usou o índice `infra_queue_rank` e levou 0,018 ms. A chamada da central com contagens e página levou 112,254 ms, com 39.372 acessos a blocos em cache, cinco leituras e nenhuma escrita temporária. O plano da função PL/pgSQL mostra o tempo agregado. Para identificar os índices de cada instrução interna seria necessário instrumentá-las separadamente.

## Comparação dos mapas antes da antecipação

Build local `index-D8NZ9Vc5.js`. Foram 60 aberturas, com cinco frias e cinco quentes em cada combinação de mapa e perfil. Os 30 pares passaram na comparação de resolução, câmera, qualidade e pós-processamento. Não houve perda de contexto nem transbordamento horizontal nessas aberturas. A carga média de um minuto do sistema variou de 2,22 a 8,73 em dez processadores lógicos.

Cada célula mostra **mediana/pior** em milissegundos. Abertura indica o primeiro estado navegável. Solo indica a textura final, que termina em segundo plano. Camadas é o primeiro toque no mapa da Infraestrutura. Busca mede a ação após o movimento de câmera. RPC é a leitura mais demorada da Infraestrutura antes de liberar o mapa.

| Perfil | Mapa | Carga | Abertura | Solo | Camadas | Busca | RPC |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | Gestão | Fria | 3627/4572 | 6930/8908 | — | 38/68 | — |
| Desktop | Gestão | Quente | 2787/3136 | 5792/7244 | — | 32/33 | — |
| Desktop | Infraestrutura | Fria | 4259/5084 | 7513/8221 | 51/56 | 35/36 | 99/169 |
| Desktop | Infraestrutura | Quente | 3059/3836 | 5941/7540 | 32/32 | 33/33 | 109/179 |
| iPhone | Gestão | Fria | 3648/3794 | 7007/7227 | — | 28/32 | — |
| iPhone | Gestão | Quente | 2996/3050 | 6361/6398 | — | 30/30 | — |
| iPhone | Infraestrutura | Fria | 4351/4423 | 7718/7738 | 33/42 | 39/42 | 96/108 |
| iPhone | Infraestrutura | Quente | 3924/4093 | 7314/7475 | 32/33 | 31/41 | 93/97 |
| Android | Gestão | Fria | 6359/7099 | 9567/10743 | — | 106/120 | — |
| Android | Gestão | Quente | 5348/5427 | 7795/8877 | — | 87/98 | — |
| Android | Infraestrutura | Fria | 6799/6859 | 9607/10626 | 58/77 | 90/110 | 87/97 |
| Android | Infraestrutura | Quente | 5711/6030 | 8511/10745 | 46/52 | 82/88 | 84/90 |

A Infraestrutura abriu em até 5 s em nove de dez tentativas de desktop e nas dez de iPhone emulado. A segunda abertura fria do desktop demorou 5.084 ms. **Com CPU reduzida em 4×, as 20 aberturas Android excederam 5 s**, tanto em Gestão como em Infraestrutura. A busca e as camadas responderam em até 120 ms nos três perfis. As cinco aberturas frias da Infraestrutura no WebKit emitiram um aviso de `ResizeObserver` cada. As respectivas medições ficaram na série.

Até o estado navegável, a Gestão recebeu 389 respostas de JavaScript com 1.828.407 bytes e a Infraestrutura recebeu 354 com 1.760.377 bytes nas cargas frias. O navegador reutilizou esses arquivos nas cargas quentes. A consulta `park` continuou trazendo cerca de 3,78 milhões de caracteres em cada nova navegação. No teste de continuidade, a retomada da rede e a atualização de chamados preservaram a planta já aberta.

### Movimento e memória

O quadro de referência usou resolução de 1366 × 768 no desktop, 656 × 1421 no iPhone e 630 × 1400 no Android. A política normal aplicou DPR 1 no desktop e 1,75 no celular. Cena e efeitos ficaram em `HIGH`. Nas 60 aberturas, o primeiro estado navegável ainda usava a saída direta. O pós-processamento já estava ativo no início e no fim de cada movimento medido. Os valores abaixo seguem a mesma convenção de mediana/pior. Para FPS, o pior é o mínimo. P95 é o percentil 95 do intervalo entre envios em cada movimento. Chamadas e triângulos são as medianas por quadro de cada movimento.

| Perfil | Mapa | Carga | FPS | P95 em ms | Chamadas | Triângulos | Geometrias | Texturas | Heap em MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Gestão | Fria | 60/59,4 | 17,9/19,9 | 877/877 | 804704/804704 | 635/635 | 143/143 | 105,2/108,6 |
| Desktop | Gestão | Quente | 60/58,1 | 17,8/20,1 | 877/877 | 804704/804704 | 635/635 | 143/143 | 184,5/189,8 |
| Desktop | Infraestrutura | Fria | 60/60 | 17,5/17,8 | 877/877 | 804704/804704 | 635/635 | 142/142 | 100/105,6 |
| Desktop | Infraestrutura | Quente | 60/60 | 17,4/18,4 | 877/877 | 804704/804704 | 635/635 | 142/142 | 137,5/141,7 |
| iPhone | Gestão | Fria | 59,7/59,6 | 19/20 | 578/578 | 672392/672392 | 622/622 | 143/143 | — |
| iPhone | Gestão | Quente | 59,7/59,7 | 20/20 | 578/578 | 672392/672392 | 622/622 | 143/143 | — |
| iPhone | Infraestrutura | Fria | 60/59,5 | 19/20 | 578/578 | 672392/672392 | 622/622 | 142/142 | — |
| iPhone | Infraestrutura | Quente | 60/59,6 | 19/20 | 578/578 | 672392/672392 | 622/622 | 142/142 | — |
| Android | Gestão | Fria | 60/58,8 | 20,9/22,5 | 576/576 | 672056/672056 | 622/622 | 143/143 | 95,8/99,8 |
| Android | Gestão | Quente | 58/57,8 | 22,8/24,4 | 575/576 | 671764/672044 | 622/622 | 143/144 | 127,1/132,5 |
| Android | Infraestrutura | Fria | 60/60 | 19,7/19,8 | 576/576 | 672056/672056 | 622/622 | 142/142 | 83,4/103,3 |
| Android | Infraestrutura | Quente | 60/59,9 | 19,6/19,9 | 576/576 | 672044/672056 | 622/622 | 142/142 | 118,8/141,1 |

## Abertura da tela de operação

A versão de controle `index-ARUEZDcl.js` começou a importar o renderizador ao montar a cena. A versão `index-DHqqjBeX.js` iniciou essa importação durante a consulta da planta. As duas compilações partiram da mesma revisão e só diferiram em `map/Park.tsx` e `map/Scene.tsx`. A segunda versão reutiliza `preloadCommercialMapCanvas`, já usado pela Gestão. O carregamento fica na rota do parque e a criação do contexto WebGL continua sob responsabilidade da cena montada.

Esta série mantém a tela normal, incluindo as camadas iniciais e a área disponível depois da navegação lateral. O canvas mediu 1078 × 768 no desktop, 656 × 1421 no WebKit e 630 × 1400 no Android. Resolução e qualidade coincidiram em cada par. As duas compilações incluem o ajuste do observador de tamanho para o próximo quadro. Nenhuma das 60 aberturas emitiu aviso de `ResizeObserver`, inclusive as 20 no WebKit. A carga média do sistema variou de 2,44 a 4,70.

A tabela mostra **mediana/pior em ms** de cinco execuções por coluna e grupo. O ganho é a mediana das cinco diferenças entre amostras de mesma ordem. A coluna final conta as aberturas da versão antecipada em até 5 s.

| Perfil | Carga | Controle | Antecipação | Ganho por par em ms | Pares mais rápidos | Até 5 s |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | Fria | 5070/5380 | 4908/5115 | 378 | 4/5 | 4/5 |
| Desktop | Quente | 4351/4870 | 4216/4243 | 192 | 5/5 | 5/5 |
| iPhone | Fria | 6481/6832 | 6052/8051 | 397 | 4/5 | 0/5 |
| iPhone | Quente | 5611/5995 | 5310/5520 | 316 | 5/5 | 0/5 |
| Android | Fria | 9864/11321 | 9591/10168 | 554 | 4/5 | 0/5 |
| Android | Quente | 8538/8905 | 8072/8455 | 338 | 5/5 | 0/5 |

O módulo 3D começou a carregar antes do fim da leitura do parque nas 30 amostras com antecipação e em nenhuma das 30 de controle. A versão adotada foi mais rápida em 27 dos 30 pares, com ganho mediano de 347,5 ms. Na terceira abertura fria do WebKit, o código começou a carregar em 3.798 ms e a consulta da planta em 3.812 ms. No par de controle, esses marcos ocorreram em 2.264 ms e 2.079 ms. O pior tempo do WebKit aumentou de 6.832 para 8.051 ms. Os tempos de recurso mostram o atraso já no início das requisições e não identificam sua causa.

**A meta de 5 s permanece em aberto na tela de operação.** A versão adotada ficou dentro dela em nove de dez aberturas de desktop e em nenhuma das vinte aberturas móveis emuladas. Esta leitura usa camadas, dimensões e compilação próprias. A série anterior de paridade usa somente a planta e não permite atribuir a diferença de tempos a uma causa específica.

### Onde a tela demora

O navegador registrou quando iniciou e terminou a leitura da planta, além da chegada do módulo principal do renderizador. A tabela usa as 30 aberturas da versão antecipada. Cada célula indica mediana/pior em milissegundos, salvo a última coluna. A RPC local está contida no tempo de leitura do navegador. A espera final começa depois da chegada de ambos os recursos e termina com o primeiro quadro navegável. As medianas foram calculadas separadamente por coluna.

| Perfil | Carga | Até pedir a planta | Leitura no navegador | RPC local | Espera final | Fração final em % |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | Fria | 1565/1711 | 290/466 | 190/372 | 3075/3128 | 62/64 |
| Desktop | Quente | 1048/1051 | 187/351 | 169/333 | 2868/3001 | 70/71 |
| iPhone | Fria | 1607/3812 | 256/313 | 180/216 | 4080/4178 | 69/69 |
| iPhone | Quente | 1138/1160 | 211/224 | 190/205 | 3956/4190 | 75/76 |
| Android | Fria | 2046/2109 | 327/337 | 181/186 | 7162/7844 | 75/77 |
| Android | Quente | 1360/1374 | 282/315 | 153/166 | 6429/6818 | 80/81 |

Em celular, a maior parte da abertura ocorre depois da transferência da planta e do módulo principal. Esse período inclui processamento das respostas, outras dependências, montagem da cena, preparação gráfica e espera pelo primeiro quadro.

### Fases da abertura móvel

Uma nova série no build `index-DHqqjBeX.js` registrou as marcas da aplicação, sem outro ensaio WebGL simultâneo. Cada linha contém **mediana/pior em ms de cinco aberturas** da tela de operação. A carga média de um minuto variou entre 2,96 e 4,70. Os dois perfis mantiveram os níveis de cena e efeitos em `HIGH`, com a primeira imagem pelo caminho direto e DPR efetivo 1,75.

| Perfil | Carga | Abertura | Contexto WebGL | Montagem da cena | Programas da imagem inicial | Envio de texturas | Cena preparada até interação |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| iPhone | Fria | 4239/4310 | 4/9 | 1015/1039 | 744/757 | 285/317 | 120/158 |
| iPhone | Quente | 3752/3777 | 1/1 | 893/920 | 738/776 | 344/350 | 131/147 |
| Android | Fria | 6266/6354 | 6/8 | 3061/3089 | 677/684 | 13/13 | 184/191 |
| Android | Quente | 5320/5390 | 4/5 | 2781/2807 | 570/609 | 11/12 | 159/164 |

A abertura inclui a navegação inteira. A montagem usa a marca `critical-scene`. Os programas e o envio de texturas usam `compile-direct` e `texture-upload`, que incluem as esperas entre lotes. A última coluna usa a distância entre `essential-scene:prepared` e `first-interactive`. As fases podem se sobrepor. Nenhum dos 20 carregamentos emitiu aviso do observador de tamanho.

O WebKit ficou dentro da meta de 5 s nas dez execuções deste diagnóstico. No Android as dez ultrapassaram o limite. As condições variaram entre a comparação de versões e este diagnóstico. A diferença entre as duas séries do WebKit ainda não tem causa identificada. A série anterior continua válida e a meta permanece em aberto.

**Android com CPU 4× mais lenta.** Nas cinco partidas frias, uma única tarefa da thread principal abrangeu toda a montagem da cena. A maior tarefa de cada abertura durou 3.472/3.502 ms. Nas partidas quentes foi 680/690 ms, sem uma tarefa que cobrisse toda a montagem. Os tempos síncronos acumulados de criação das geometrias das entidades foram 19/20 ms a frio e 15/21 ms a quente. A geração das texturas de solo marcou 205/206 e 170/172 ms. Esses dois contadores abrangem apenas as funções instrumentadas.

Em uma rodada adicional de CPU, a abertura fria levou 6.798 ms e a quente 5.897 ms. Durante a montagem, de 3.001 amostras frias e 2.986 quentes, 501 e 512 caíram na biblioteca de recorte de polígonos (`polygon-clipping`), respectivamente 16,7% e 17,1%. A preparação das texturas de folhas em `createPilotLeafAtlas` e `createInternalLeafAtlas` também apareceu entre as funções mais frequentes. A função `computeBoundingSphere` do Three.js respondeu por 309 amostras na partida quente. As contagens indicam onde investigar e não permitem prever a economia de tempo de uma mudança.

**WebKit.** O trecho entre o término da ligação dos programas e o fim da leitura de seus atributos e parâmetros consumiu 512/529 ms a frio e 512/552 ms a quente. No Android foram 225/235 e 252/290 ms. O WebKit do ensaio não expôs o observador de tarefas longas. A duração da leitura e do envio de texturas inclui tempo de espera e trabalho efetivo, sem separar quanto foi gasto em cada um.

**Próximos testes para manter a cena integral**

1. Identificar os recortes de geometria que dependem apenas da revisão da planta e do tema. Preparar esses vetores e os pixels das folhas em um Web Worker, como já ocorre com a geometria da sede em `headquartersPreparationResource`. Comparar os vetores, as texturas e as imagens com os atuais. Cada renderizador deve continuar dono dos próprios objetos WebGL.
2. Medir a espera entre lotes em `prepareCompiledPrograms` e `nextPreparationSlot`. Nos navegadores sem `scheduler.postTask`, comparar a rotina atual com um `MessageChannel` cancelável para o trabalho crítico. Preservar o limite de tempo e de itens por lote, a pausa em aba oculta, a confirmação de que todos os programas terminaram a ligação e o cancelamento na desmontagem.
3. Repetir cinco aberturas frias e cinco quentes por perfil, a comparação visual, o mesmo arco de câmera e os ciclos de continuidade. Aceitar um ganho somente após conferir resolução, camadas, luz, materiais, câmera, toque e retenção de memória.

Uma última conferência de paridade no WebKit repetiu a configuração de comparação dos mapas, com uma amostra fria e uma quente por rota, no build adotado. Gestão abriu em 3.780 e 3.206 ms. Infraestrutura abriu em 4.049 e 3.641 ms. Os dois pares coincidiram em enquadramento, resolução, qualidade e pós-processamento durante o movimento. Não houve aviso de `ResizeObserver`. Esta amostra complementar não substitui a série anterior de cinco pares.

## Continuidade e retenção do mapa

As medições de memória abaixo usam Chrome desktop, no mesmo documento, com coleta de lixo a cada abertura e fechamento. A navegação alterna o painel com o mapa pelo histórico da aplicação.

- Na primeira compilação, `index-B0v9qW0c.js`, em cinco fechamentos a contagem de ouvintes aumentou de 308 para 336, os nós do DOM passaram de 1.374 para 1.710 e o heap de 59,2 para 83,8 MiB. Cada novo ciclo acrescentava sete ouvintes e 84 nós. Em uma perda de WebGL, o carregador também cobriu o botão da planta de apoio.
- A inspeção das referências encontrou renderizadores anteriores presos a callbacks de descarte de objetos reutilizados e a objetos da preparação de pós-processamento. O encerramento do canvas agora libera a preparação e descarta os recursos somente depois de verificar quem continua usando cada um. O teste com dois renderizadores compartilha geometria, material e textura, reexecuta o efeito de montagem, fecha um canvas, verifica a imagem do outro e reabre um terceiro. O pixel central e a chamada de desenho ficaram iguais. Cada objeto compartilhado recebeu um único evento de descarte ao fechar o último canvas da dupla.
- No ensaio intermediário com `index-CWyZDk8G.js`, em dez fechamentos os ouvintes ficaram em 308 e os nós variaram de 1.306 a 1.308. A cada reabertura, a coleta encontrou um único renderizador, com 830 nós e 344 a 346 ouvintes. Ainda houve variação de heap, de 43,3 para 51,4 MiB no painel e de 65,6 para 69,7 MiB com o mapa aberto.
- Para investigar o crescimento residual, fizemos uma série separada com nove fechamentos. Do segundo ao nono, a categoria `code` do V8 cresceu 6.801.696 bytes. Em `object` houve queda de 41.804 bytes, em `array` queda de 5.788 e em `closure` queda de 504. O armazenamento auxiliar informado pelo Chrome permaneceu em 34.392.076 bytes nesse intervalo. A maior parte do aumento medido nessa comparação corresponde ao código do motor. O teste cobre esses ciclos e não garante um teto de memória durante todo um dia de operação.

### Repetição na compilação `index-D8NZ9Vc5.js`

A primeira consulta do parque recebeu um erro 503 simulado. A ação **Tentar novamente** obteve resposta 200. Ao trocar de aba, o Chrome perdeu o foco, mas manteve o documento visível. Por isso o ensaio também simulou a mudança de visibilidade por 1,8 s. A câmera, a cena e o renderizador permaneceram os mesmos no retorno. Após desconexão, inserimos um chamado em outra transação, restauramos a rede e verificamos o protocolo pela busca. A aplicação atualizou as camadas e não precisou consultar de novo a base do parque.

A extensão `WEBGL_lose_context` provocou duas perdas de contexto. Da primeira solicitação de restauro ao mapa disponível passaram 409 ms. Na segunda, a planta de apoio pôde ser acionada com o ponteiro, exibiu 1.578 caminhos SVG e permitiu buscar B1, abrir a ficha e voltar ao 3D.

As dez reaberturas seguintes levaram **2.362 ms de mediana e 4.360 ms no pior caso**. Repetimos a verificação nas 22 relações externas monitoradas sem encontrar alterações.

| Estado após coleta | Nós DOM | Ouvintes | Renderizadores acessíveis | Heap inicial → final |
| --- | ---: | ---: | ---: | ---: |
| Painel | 1.308–1.310 | 308 | 1 | 43,3 → 51,3 MiB |
| Mapa | 832 | 341–343 | 1 | 65,4 → 70,2 MiB |

Um renderizador ainda era alcançável no painel após cada fechamento. A reabertura seguinte voltou a ter um único renderizador e uma única cena ativa. Do segundo ao décimo fechamento, a categoria de código aumentou 5.926.504 bytes, objetos 226.412 bytes, arrays 84.708 bytes e closures 14.504 bytes. O armazenamento auxiliar variou 228 bytes entre esses dois pontos. O ensaio afasta o acúmulo de renderizadores observado antes da correção. O heap total ainda cresceu durante a sequência.

### Repetição com a antecipação no build `index-DHqqjBeX.js`

Uma primeira execução coincidiu com outro ensaio WebGL e foi interrompida manualmente após sete ciclos. A carga média de um minuto chegou a 27,21 em dez processadores lógicos. Os tempos observados foram 7.068, 10.087, 8.317, 9.213, 11.233, 9.760 e 14.916 ms. Houve um único renderizador por reabertura, 835 nós com o mapa aberto e 308 ouvintes no painel. A execução incompleta permanece separada das séries de dez ciclos.

Repetimos o ensaio sem outro teste WebGL simultâneo. **As dez reaberturas levaram 1.890 ms de mediana e 2.192 ms no pior caso.** O erro inicial 503 foi seguido de 200 após a nova tentativa. A troca de aba preservou a câmera e o contexto. O Chrome perdeu o foco sem ocultar o documento, por isso o evento de visibilidade foi simulado. Na reconexão houve duas leituras de camadas e nenhuma leitura extra da planta. O chamado criado durante a desconexão apareceu na busca. O contexto foi restaurado em 410 ms. Na segunda perda, o botão de apoio abriu a planta com 1.578 caminhos SVG. A busca de B1, a ficha e a volta ao 3D funcionaram.

| Estado após coleta | Nós DOM | Ouvintes | Renderizadores acessíveis | Heap inicial → final |
| --- | ---: | ---: | ---: | ---: |
| Painel | 1.311–1.313 | 308 | 1 | 43,3 → 54,0 MiB |
| Mapa | 835 | 341–343 | 1 | 68,7 → 73,5 MiB |

O mapa manteve uma cena ativa e um único renderizador em cada reabertura. Do segundo ao décimo fechamento, a categoria de código do V8 cresceu 5.705.204 bytes, objetos 107.620 bytes e arrays 77.240 bytes. A categoria de closures diminuiu 112 bytes. O armazenamento auxiliar aumentou 183 bytes nesses dois pontos. Os resultados de memória não demonstram estabilização do heap total. O teste verificou novamente as 22 relações externas sem alterações.

## Rede viária e texturas de folhas

Amostras de CPU identificaram a rede viária como candidata a processamento paralelo. Em uma execução instrumentada de Node, 146 operações de recorte de polígonos somaram 219,52 dos 252,34 ms de construção da rede. As molduras de 264 lotes externos consumiram 7,03 ms ao todo. Gerar as malhas viárias em outro motor JavaScript mudou a triangulação em algumas emendas. Por exemplo, o pavimento da mesma planta produziu 5.752 vértices no Node e 5.757 no Bun. Por isso o protótipo faz os cálculos no motor do próprio navegador.

O build `index-Dbf694UL.js` combina duas mudanças na cópia isolada de `index-DHqqjBeX.js`. As duas entraram na revisão `f7527e02`. Os identificadores de build e os resultados correspondem às cópias medidas antes da integração.

- Ao abrir o parque da Infraestrutura, um Web Worker prepara as sete superfícies viárias da referência local, inclusive a usada para seleção. A tela só reaproveita a preparação quando o contorno de Ubiretama e os quatro cruzamentos coincidem com a planta consultada. O PostgreSQL ordena as vias por identificador. Para comparar, o código ordena os quatro contornos inteiros e conserva cada vértice, furo e repetição. Se a planta divergir, o worker falhar ou a espera vencer, o renderizador segue o cálculo normal. O mapa comercial mantém o cálculo original. Não se enviam dados da sessão ou da operação ao worker.
- A preparação das texturas de folhas usa um histograma dos valores de transparência no cálculo dos níveis de detalhe. Os modelos de pixels são reutilizados. Cada montagem recebe seus próprios buffers de geometria e texturas. O cálculo precisa terminar antes da apresentação da cena.

Em cinco preparações no Node com o inventário de ensaio, a construção síncrona das sete superfícies ocupou **209,39/400,84 ms** na thread principal. Recriar as geometrias com os vetores recebidos consumiu **0,34/3,62 ms**. Iniciar o worker de teste, carregar os módulos TypeScript, calcular e transferir consumiu **578,04/716,49 ms** de tempo decorrido. Apenas a parte que coincide com outras operações pode ser absorvida pela execução paralela. As sete superfícies mantiveram 34.039 triângulos e 27 vetores com 1.477.746 bytes. Os testes compararam índices, posições, normais, coordenadas de textura e limites, incluindo a ordem dos cruzamentos devolvida pelo banco. Também cobriram cancelamento, falha, encerramento e descarte entre dois consumidores.

### Conferências na cópia combinada

No primeiro ensaio curto, uma abertura fria e uma quente por perfil, o Android marcou 5.878 e 4.999 ms, o WebKit 6.197 e 3.771 ms e o desktop 4.827 e 2.842 ms. As seis aberturas usaram a rede preparada. Em cada par houve um download e duas instâncias do worker, uma por documento. O arquivo mediu 471.451 bytes brutos e 127.094 bytes numa compressão gzip local. Essa compressão serve para estimar o tamanho e não foi aplicada pelo servidor do ensaio.

Na comparação de imagens em 1.366 × 768, as cinco vistas de Gestão e Infraestrutura tiveram **zero pixels divergentes**. Foram comparadas as vistas geral, dos pavilhões, rural, de gastronomia e do interior. A neutralização dos sinais de venda e os ajustes de câmera seguem o ensaio `parity.mjs`.

Uma repetição do arco de câmera no Android confirmou os mesmos 630 × 1.400 pixels, DPR 1,75, qualidade `HIGH` e pós-processamento nos dois mapas. A mediana por quadro foi de 576 chamadas e 672.056 triângulos nos quatro movimentos. Gestão registrou 59,4 e 59,5 FPS, e Infraestrutura 60,0 e 60,3 FPS. A abertura fria e a quente levaram 6.230 e 5.129 ms em Gestão e 5.671 e 4.613 ms na Infraestrutura. O toque em **Camadas** levou 56 e 45 ms. Na busca foram 122 e 79 ms na Gestão e 86 e 85 ms na Infraestrutura. É uma verificação de paridade com uma execução de cada condição.

### Dez reaberturas com a rede preparada

O teste de continuidade voltou a passar na sequência de erro 503 e nova tentativa, troca de aba, reconexão e duas perdas de WebGL. A câmera permaneceu na mesma posição. A restauração levou 430 ms e o apoio exibiu 1.578 caminhos com busca funcional. Houve uma única transferência e uma única instância do worker em todo o documento. As dez reaberturas usaram a preparação da rede e levaram **1.456,5/2.418 ms**. A verificação das 22 relações externas passou sem alterações.

| Estado após coleta | Nós DOM | Ouvintes | Renderizadores acessíveis | Heap inicial → final |
| --- | ---: | ---: | ---: | ---: |
| Painel | 1.311–1.313 | 308 | 1 | 43,2 → 53,9 MiB |
| Mapa | 835 | 341 | 1 | 68,5 → 72,9 MiB |

O armazenamento auxiliar do V8 no último fechamento foi de 36.575.653 bytes, cerca de 2,18 MB acima do ensaio anterior. Esse custo é compatível com os vetores de vias e os dois modelos de texturas. Do segundo ao décimo fechamento o armazenamento auxiliar variou 187 bytes, a categoria de código cresceu 5.746.632 bytes, objetos 107.748 e arrays 78.864 bytes. A categoria de closures diminuiu 112 bytes. O aumento do heap total permanece registrado.

### Comparação com as mesmas camadas de operação

Comparamos novamente os dois builds na mesma janela de medição, alternando a ordem em cada par. O controle `index-DHqqjBeX.js` já antecipa o renderizador. A cópia `index-Dbf694UL.js` acrescenta a preparação viária em paralelo e o reaproveitamento das texturas de folhas. A carga média do sistema variou de 2,09 a 4,11. Cada linha reúne cinco pares. Os tempos de abertura aparecem como **mediana/pior em ms**. O ganho é a mediana das diferenças pareadas.

| Perfil | Carga | Controle | Vias e folhas | Ganho em ms | Até 5 s na cópia |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Fria | 3436/3733 | 3256/3319 | 187 | 5/5 |
| Desktop | Quente | 2871/2872 | 2707/2740 | 149 | 5/5 |
| iPhone | Fria | 4004/4362 | 3948/4001 | 72 | 5/5 |
| iPhone | Quente | 3606/3678 | 3437/3520 | 158 | 5/5 |
| Android | Fria | 6060/6217 | 5341/5412 | 706 | 0/5 |
| Android | Quente | 5142/5176 | 4421/4493 | 718 | 5/5 |

A cópia abriu mais rapidamente em todos os 30 pares, com ganho mediano de 193 ms. A meta de 5 s passou de 20 para 25 das 30 aberturas. **O Android emulado ainda passou de 5 s nas cinco aberturas frias.** Neste grupo a montagem da cena caiu de 2.969/2.987 para 2.231/2.241 ms. Em carga quente, de 2.681/2.711 para 1.868/1.889 ms. A medição conjunta não permite separar a contribuição de cada mudança.

O ensaio usou a rota original, a qualidade adaptativa e o carregador até o primeiro quadro interativo. Em todas as 60 aberturas a busca do renderizador começou antes do fim da consulta da planta. Houve 30 preparações viárias aproveitadas na cópia e 15 transferências pelo servidor. Os 30 controles mantiveram o cálculo anterior, sem transferir o worker. A câmera, as medidas do canvas e os níveis de qualidade foram preservados. As 22 relações externas não mudaram. Nenhum aviso de tamanho foi registrado. Os tempos absolutos do mesmo controle variaram entre sessões da máquina compartilhada, por isso o ganho acima usa apenas pares desta sessão.

### Verificação de elementos distantes

A referência já elimina áreas remotas fora da margem de contexto de 15 unidades do mapa. As 22 construções, 111 árvores e duas manchas de terreno remanescentes do contexto territorial não têm itens classificados para remoção. Das 58 vias unificadas, 30 passam dessa margem. Todas as 30 são eixos protegidos ou continuações previstas para o parque.

Para a primeira abertura fria da cópia por perfil, projetamos as coordenadas do terreno com a matriz de projeção e a inversa da matriz de câmera observadas no navegador. Entre os 214 pontos dessas vias além da margem, 87 estavam no campo de visão de cada celular, distribuídos em 15 vias. No desktop, eram 70 pontos em 14 vias. A projeção verifica o enquadramento e não desconta obstáculos. Como parte desse território já compõe o enquadramento inicial, mantivemos sua preparação e a seleção disponíveis desde o primeiro quadro.

## Antecipação adicional testada e descartada

Uma segunda cópia isolada, `index-CeIrcnzH.js`, iniciou o carregamento do código da cena e a preparação das vias assim que o usuário entrou no endereço do mapa, após as verificações de usuário, organização e comissão e durante a leitura de edições e permissões da Infraestrutura. A versão com vias e folhas, `index-Dbf694UL.js`, mantém o início desses trabalhos na tela da planta, após a validação do contexto.

No teste de acesso, seguramos a resposta de `infra_context` e confirmamos que esta era a única RPC da Infraestrutura solicitada. O código estático carregou sem criar o canvas, sem consultar a planta e sem começar o trabalho da sede. Uma recusa simulada interrompeu a preparação pendente. Foco e passagem do ponteiro no atalho do painel não dispararam o carregamento 3D. Voltar ao painel durante a preparação interrompeu o worker. Após a concessão de acesso, o parque e a busca funcionaram. Um bloqueio simulado do worker fez a cena recorrer ao cálculo normal. A primeira versão dessa experiência tentou iniciar o worker duas vezes no caso de bloqueio. A cópia medida limitou a uma tentativa durante a visita e passou novamente nas quatro verificações.

O comparativo usou cinco pares por linha em ordem alternada. Cada célula de tempo indica **mediana/pior em ms**. A carga média de um minuto variou de 2,03 a 5,68. Houve 60 aberturas válidas, sem alertas de tamanho nem mudanças nas 22 relações externas.

| Perfil | Carga | Vias e folhas | Antecipação adicional | Pares mais rápidos com a antecipação adicional |
| --- | --- | ---: | ---: | ---: |
| Android | Fria | 5459/5534 | 5383/5763 | 3/5 |
| Android | Quente | 4472/4552 | 4578/4673 | 0/5 |
| iPhone | Fria | 3959/4149 | 3876/3897 | 4/5 |
| iPhone | Quente | 3351/3523 | 3370/3435 | 1/5 |
| Desktop | Fria | 3269/3369 | 3250/3369 | 3/5 |
| Desktop | Quente | 2721/2723 | 2706/2739 | 3/5 |

No Android, a mediana do início da leitura do contexto até o pedido da planta passou de 370 para 408 ms a frio e de 359 para 583 ms a quente. A mediana da abertura fria caiu 76 ms, mas o pior caso aumentou 229 ms. **Todas as cinco partidas quentes do Android ficaram mais lentas e nenhuma partida fria desse perfil chegou a 5 s.** No conjunto, a antecipação adicional venceu 14 dos 30 pares e teve atraso mediano pareado de 2,5 ms. As duas versões terminaram com 25 das 30 aberturas dentro da meta. A versão integrada preserva a verificação do contexto antes de preparar o mapa.

## Abertura das camadas e atualização da rede

O mapa espera a autorização da edição e então carrega a tela e o renderizador sob demanda. Cada importação pendente é compartilhada. Ao sair durante a leitura, o componente que perdeu o foco não monta uma cena. Em caso de falha, o tratamento de erro da rota permite tentar novamente. A alteração não inicia requisições de mapa na fila, no painel ou no formulário público.

A preparação elétrica usa faixas de posição Z só para eliminar candidatos fora do alcance dos cálculos. Limites incomuns voltam à lista integral. O cálculo de posição e altura continua nos mesmos solucionadores. Se apenas o vínculo de um transformador mudar, a preparação dos postes é reutilizada. Dez cenários em duas geometrias preservaram as posições e a assinatura dos vértices dos fios, inclusive após a mudança no cálculo dos limites dos anéis. No primeiro conjunto, a mediana do cálculo completo foi de 42,52 ms na origem. Na candidata, 35,16 ms para a primeira preparação e 0,28 ms para uma atualização de vínculo. São medições do cálculo isolado em Node.

A comparação usou duas cópias com as mesmas sete marcas de medição. O controle `index-T_8x_szZ.js` já continha o preparo de vias e folhas. A candidata `index-D6xnt7M1.js` combinou a mudança de carregamento e o índice elétrico. Os arquivos de código do canvas e do worker eram idênticos. A captura antecedeu o novo selo de transformador nos agrupamentos e a iteração sobre limites de anéis. A tabela mostra **mediana/pior em ms**.

| Perfil | Carga | Controle | Candidata | Pares com ganho |
| --- | --- | ---: | ---: | ---: |
| Android | Fria | 5799/5902 | 5633/5770 | 4/5 |
| Android | Quente | 4923/5142 | 4724/4742 | 5/5 |

O ganho mediano pareado chegou a 148 ms a frio e 196 ms a quente. O Android frio continuou acima de cinco segundos nas cinco aberturas. As 22 relações de origem, a câmera, a resolução de 630 × 1400 e a qualidade HIGH foram preservadas. O ensaio adicional com um único par por perfil mostrou 4.054 → 3.684 ms a frio e 3.432 → 3.131 ms a quente no WebKit. No desktop foram 3.370 → 3.256 e 2.901 → 2.636 ms. Esses pares servem como verificação adicional. As comparações de desempenho valem para cada sessão sob a mesma carga de máquina.

## M08 em três sessões prolongadas

O build otimizado `index-DbV7ZU7S.js` inclui a atualização da camada elétrica, a revisão de limites e o novo indicador de transformador nos grupos. Rodamos o Chrome 159 em três sessões independentes de 60 reaberturas cada. Um segundo processo por sessão permaneceu no painel, sem abrir a maquete. Para reproduzir, use o comando de continuidade indicado no início, com `INFRA_PERF_CYCLES=60`, `INFRA_PERF_CONTROL=1`, `INFRA_PERF_HEAP=1` e `INFRA_PERF_RUNS=1`. Repita em três diretórios de saída distintos. A medição inclui coleta de lixo forçada nos dois processos e análise de amostras do heap.

**Resultado funcional.** As 180 aberturas retomaram o parque com uma cena, um canvas conectado, um renderizador disponível, 110 texturas e 633 geometrias. Houve recuperação do erro simulado 503 para 200, foco e câmera preservados, retomada de rede, restauração do contexto e modo de apoio com 1.578 caminhos. As 22 relações de origem permaneceram idênticas em cada série. O ensaio separado de dois renderizadores e remontagem também passou.

Na saída, o Chrome encontrou zero cenas conectadas. Uma referência ao último renderizador continuou acessível após mais cinco segundos, com o canvas desconectado e o contexto perdido. O total de ouvintes no último ciclo das três execuções voltou a 341 no mapa, 309 no painel após o mapa e 277 no painel de controle. Em coletas intermediárias houve picos de até 343 no mapa e 346 no painel. O perfil do V8 registrou 77 nós nativos desligados nos quatro pontos de coleta após sair, 72 no mapa e zero no controle.

| Heap mediano em MiB | Ciclo 1 | Ciclo 10 | Ciclo 30 | Ciclo 60 |
| --- | ---: | ---: | ---: | ---: |
| Painel após o mapa | 43,57 | 53,79 | 55,06 | 56,00 |
| Mapa reaberto | 68,45 | 72,52 | 73,58 | 74,46 |
| Controle ao sair | 8,76 | 9,47 | 9,69 | 9,93 |
| Controle ao reabrir | 9,04 | 9,50 | 9,73 | 9,93 |

**Limitação de memória.** Entre os ciclos 30 e 60 a mediana das variações individuais do heap foi de +0,85 MiB após sair e +0,96 MiB no mapa. O controle variou +0,17 MiB e +0,18 MiB. No perfil após a saída a diferença mediana de código compilado foi +756,1 KiB, de objetos +9,6 KiB, de arrays +2,7 KiB e de closures +0,1 KiB. Os perfis de objetos e o total do heap têm bases de cálculo diferentes. A contagem de cenas permaneceu estável, mas os dados não comprovam um teto de memória.

Uma contraprova em Node com o React Three Fiber 9.8.2, sem GPU ou sessão de usuário, encontrou referência ao último estado do laço de quadros. A retirada do uso de WeakRef no diagnóstico preservou a contagem. Em uma cópia experimental da biblioteca, mover três variáveis do módulo para o escopo das funções permitiu liberar a referência. O ensaio é uma pista sobre a última raiz retida. Não demonstra a origem de toda a variação no navegador. A aplicação usa a biblioteca publicada, sem alteração nas dependências.
