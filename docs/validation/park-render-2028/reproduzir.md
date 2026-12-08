# Reprodução local

Use dois checkouts, um em `4b971b9a` e outro na revisão indicada no relatório. Instale as dependências do repositório e o Playwright com o canal Chrome disponível. Se o Playwright estiver fora da árvore de dependências, defina `PLAYWRIGHT_MODULE` com o caminho absoluto do pacote. Em cada checkout, os comandos abaixo geram o build distribuível e um segundo build de produção Vite com instrumentação de QA.

```sh
npm install
npm run build -- --manifest --outDir dist
node scripts/commercial-map-performance/bundle-report.cjs dist --assert-independent
VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build -- --manifest --outDir dist-qa
```

Sirva os dois diretórios de QA em processos separados, com o servidor gzip do repositório. Os exemplos usam a porta 4517 para a base e 4520 para a candidata.

```sh
node scripts/commercial-map-performance/serve-public-preview.cjs /caminho/base/dist-qa 4517
node scripts/commercial-map-performance/serve-public-preview.cjs /caminho/candidata/dist-qa 4520
```

## Gestão

Execute os coletores do checkout da candidata nas duas origens. A API sintética local compartilha a mesma fixture em memória. O cliente percorre sessão, organização, admissão, consultas paginadas, transformação, seleção e consulta individual de preço. O servidor envia JSON gzip. O navegador mantém seu cache HTTP normal. A revisão e as respostas de acesso são determinísticas. A assinatura de teste nunca é usada para autenticar na infraestrutura da feira.

```sh
mkdir -p /tmp/park-review/series
node node_modules/tsx/dist/cli.mjs scripts/commercial-map-performance/review-inventory.ts /tmp/park-review/inventory.json
for n in 01 02 03 04 05 06 07 08 09 10; do
  case "$n" in
    01|03|05|07|09) builds='base final' ;;
    *) builds='final base' ;;
  esac
  for build in $builds; do
    port=4517
    if [ "$build" = final ]; then port=4520; fi
    MAP_REVIEW_NETWORK=8mbps node scripts/commercial-map-performance/management-review.cjs \
      "$port" /tmp/park-review/inventory.json "/tmp/park-review/series/$n-$build" || exit 1
  done
done
REVIEW_REVISION=$(git rev-parse --short HEAD) node scripts/commercial-map-performance/review-summary.cjs \
  /tmp/park-review/series /tmp/park-review/inventory.json /tmp/park-review/gestao.json
```

Rode o laço em um shell POSIX. Cada execução cria um navegador e um contexto novos. `MAP_REVIEW_REOPEN=1` acrescenta uma carga completa e mede o reload no mesmo contexto. `MAP_REVIEW_CAPTURE=1` grava as poses. `MAP_REVIEW_VIDEO=1` grava o percurso. Mantenha essas três opções desligadas na série fria. O teste projeta o centro cadastral de Q-D-01 na câmera depois do gesto. Ele espera o título resolvido e os valores da ficha. A amostra de órbita contém 90 intervalos de quadros submetidos. A contagem de chamadas do renderer usa o instante amostrado.

Para reproduzir a galeria nas três escalas, use o mesmo JSON com os UUIDs e as duas portas anteriores. As capturas rodam em sessões separadas da série de tempo. O utilitário de recortes valida as poses, o DPR, o tier e a resolução antes de comparar os pixels.

```sh
MAP_REVIEW_CAPTURE=1 node scripts/commercial-map-performance/management-review.cjs 4517 /tmp/park-review/inventory.json /tmp/park-review/photos-base
MAP_REVIEW_CAPTURE=1 node scripts/commercial-map-performance/management-review.cjs 4520 /tmp/park-review/inventory.json /tmp/park-review/photos-final
python3 scripts/commercial-map-performance/appearance-crops.py management /tmp/park-review/photos-base /tmp/park-review/photos-final /tmp/park-review/crops
```

Para examinar os commits React e o agendamento da thread principal, faça um build adicional com o React de profiling, em uma porta própria. O coletor remove argumentos dos eventos do trace e grava somente nomes, tempos e identificadores de processo/thread. Abra o JSON descompactado no painel Performance do Chrome. Os tempos desse ensaio devem ser interpretados separadamente dos da série principal.

```sh
VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build -- \
  --config scripts/commercial-map-performance/management-profile.config.ts --outDir /tmp/park-review/profile
node scripts/commercial-map-performance/serve-public-preview.cjs /tmp/park-review/profile 4521
MAP_REVIEW_PROFILE=1 node scripts/commercial-map-performance/management-review.cjs \
  4521 /tmp/park-review/inventory.json /tmp/park-review/trace
```

O ensaio do Portal usa a fixture de referência do renderer e o scheduler de prewarm do projeto. Execute uma vez por origem, com a URL e o diretório de saída correspondentes.

```sh
STARTUP_LOCAL_SESSION=1 STARTUP_BASE_URL=http://127.0.0.1:4517 \
  STARTUP_OUTPUT=/tmp/park-review/prewarm-base STARTUP_ROUNDS=1 STARTUP_TIER=MEDIUM \
  STARTUP_APPEARANCE=warm-natural STARTUP_PRESENTED_GESTURE=1 \
  node scripts/commercial-map-performance/startup-matrix.cjs
```

## Parque Completo

A reprodução do público usa o servidor de RPCs sintéticas do próprio projeto. O Chrome mapeia o domínio do parque para loopback. O script de geração usa a mesma planta de referência que a fixture da Gestão e aplica a projeção publicada de lotes e estados.

```sh
node node_modules/tsx/dist/cli.mjs scripts/public-park/fixtures.ts /tmp/park-review/public.json
node scripts/public-park/preview.cjs /caminho/base/dist-qa /tmp/park-review/public.json 56331
node scripts/public-park/preview.cjs /caminho/candidata/dist-qa /tmp/park-review/public.json 56332
node scripts/public-park/review-series.cjs 56331 56332 /tmp/park-review/public-series.json 10
```

## Ensaios isolados

```sh
node scripts/commercial-map-performance/park-layout-cpu.cjs 4b971b9a
node scripts/commercial-map-performance/pavilion-materials-cpu.cjs 4b971b9a
```

## Prontidão, clima e qualidade

Os scripts de qualidade usam a rota interna de QA no build instrumentado. A sessão sintética é instalada somente em loopback. A revisão da fixture aceita as fases comerciais oficiais no evento que simula mudança de status.

```sh
export MAP_QA_LOCAL_SESSION=1
BOOT_BASE_URL=http://127.0.0.1:4520 BOOT_OUTPUT=/tmp/park-review/boot BOOT_EXPECT_READY=1 \
  node scripts/commercial-map-performance/boot-readiness.cjs
VISIT_BASE_URL=http://127.0.0.1:4520 VISIT_OUTPUT=/tmp/park-review/quality \
  node scripts/commercial-map-performance/quality-parity.cjs
PARK_URL=http://127.0.0.1:4520 PARK_PROFILE=classic PARK_OUTPUT=/tmp/park-review/classic \
  node scripts/commercial-map-performance/park-appearance-parity.cjs
node -e "require('node:fs').writeFileSync('dist-qa/qa-build-manifest.json', JSON.stringify({ revision: process.argv[1] }))" "$(git rev-parse HEAD)"
PARK_URL=http://127.0.0.1:4520 PARK_OUTPUT=/tmp/park-review/weather \
  node scripts/commercial-map-performance/park-weather.cjs
```

Cronometre cada série com uma única instância do navegador de benchmark em atividade. Os ensaios de falha, vídeo, React, timer da GPU e isolamento de materiais têm execução própria. A rede limitada usa o mesmo perfil para os dois builds. Registre processos de renderização concorrentes, o primeiro e o último quadro, a dispersão e a ordem dos pares.
