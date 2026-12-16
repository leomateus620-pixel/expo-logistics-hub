# Como repetir o ensaio de Santa Rosa

Todos os caminhos de comandos partem da raiz do projeto. Guarde `QA` fora do checkout. Só a regeneração do campo e as diferenças contra as fotos precisam dos originais. A aplicação, os testes, o percurso e as três poses funcionam com o WebP versionado.

## Dependências

Use o lock `bun.lock`. O ensaio usou Node 24, Playwright 1.62.1 com Chrome e WebKit, Sharp 0.35.6 e FFmpeg com libx264. Para a parte fotográfica usei Python 3.12, NumPy 2.5.5, Pillow 13 com LittleCMS, OpenCV 5.1, SciPy 1.18.1 e scikit-image 0.26. Essas ferramentas de comparação ficam fora das dependências do produto.

~~~bash
bun install --frozen-lockfile
npm run typecheck
npm test -- --maxWorkers=3 --testTimeout=60000
node scripts/spatial-cleanup/generate.cjs --check
export QA="$(mktemp -d)"
export PERF=scripts/commercial-map-performance
node_modules/.bin/tsx "$PERF/review-inventory.ts" "$QA/g.json"
node_modules/.bin/tsx scripts/public-park/fixtures.ts "$QA/p.json"
~~~

Se necessário, instale Playwright e Sharp em um prefixo externo e inclua os módulos em `NODE_PATH`. O WebKit precisa do binário da versão correspondente do Playwright. O roteiro de voo aceita `FFMPEG` para localizar o executável.

## Builds e comparação

Prepare três diretórios de origem independentes. Guarde separadamente os resultados e rode os scripts de validação da candidata para todos os builds.

| Nome | Código | Porta de exemplo |
| --- | --- | ---: |
| `controle` | `a47e8981ce78b14da23bcddfe8f00119e1805959` | 4811 |
| `alinhado` | Mesmo commit, trocando somente azimute −128 por 23,365 e elevação 7,5 por 2,51 em `PARK_TWILIGHT.dusk` | 4812 |
| `final` | Código da PR | 4826 |
| `release` | Código da PR sem instrumentação | 4827 |

Em cada origem, exporte o `QA` comum e defina `NAME` e `PORT` conforme a tabela. Os dois documentos HTML devem vir do worker do próprio build. A prévia é vinculada ao loopback e responde com fixtures. O smoke resolve o domínio público para o endereço local.

~~~bash
export NAME=final PORT=4826
export DEST="$QA/$NAME/build"
if [ "$NAME" = release ]; then
  unset VITE_COMMERCIAL_MAP_DIAGNOSTICS
else
  export VITE_COMMERCIAL_MAP_DIAGNOSTICS=true
fi
npm run build
mkdir -p "$DEST"
cp -R .output/. "$DEST/"
node --input-type=module - <<'JS'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const dir = process.env.DEST
const {default: worker} = await import(pathToFileURL(dir + '/server/index.mjs'))
for (const route of ['mapa-comercial','parque-completo']) {
  const response = await worker.fetch(new Request('http://127.0.0.1/' + route), {})
  if (!response.ok) throw Error(String(response.status))
  const doc = route === 'mapa-comercial' ? 'index.html' : 'parque-completo.html'
  writeFileSync(dir + '/public/' + doc, await response.text())
}
JS
node scripts/public-park/preview.cjs "$DEST/public" "$QA/p.json" "$PORT"
~~~

Execute a seguir em outro terminal, a partir da candidata, com as mesmas variáveis `QA` e `PERF`. As poses aceitam abertura com ou sem o uniform novo. A verificação do hash exige que o WebP servido pela candidata seja o mesmo do checkout.

~~~bash
review_clock() {
  node "$PERF/light-clock-review.cjs" "$1" "$QA/g.json" "$QA/$2/$3" "$4" "$5" "${6:-warm-natural}"
}

capture_views() {
  review_clock "$1" "$2" detail photo detail
  review_clock "$1" "$2" fluidity photo fluidity
  review_clock "$1" "$2" ultra photo ultra-realistic
}

capture_views 4811 controle
capture_views 4812 alinhado
capture_views 4826 final
review_clock 4826 final auto photo auto
for q in detail fluidity ultra-realistic; do
  review_clock 4826 final "classic-$q" photo "$q" classic
done
review_clock 4826 final fallback photo-fallback detail
review_clock 4826 final fallback-ultra photo-fallback ultra-realistic
review_clock 4826 final panorama panorama ultra-realistic
MAP_EMULATE_P3=1 review_clock 4826 final p3 photo detail
review_clock 4826 final filme flight ultra-realistic
~~~

A captura do canvas acontece no mesmo frame, após o compositor. A passagem de atmosfera isolada oculta os demais nós só durante essa captura e restaura a visibilidade em seguida. O vídeo mede cada pose em instantes fixos de 1/30 s e verifica a decodificação dos arquivos. O modo `FILM_PREVIEW=1` é um ensaio curto de baixa taxa para revisão do percurso. Para publicar medições, use a taxa completa.

## Custos e navegação

Execute em série, sem outro cliente WebGL competindo pela GPU. A prova de memória força coleta em uma sessão separada. O teste `idle` usa um perfil descartável de Chrome, com uma única aba inicial em branco, para que o navegador possa realmente colocá-la em segundo plano. Use uma instância nova para cada build. Em macOS, `CHROME` pode apontar ao executável dentro de Google Chrome.app. O processo de teste fecha o navegador ao concluir.

~~~bash
measure_clock() {
  for suffix in a b c; do
    MAP_REVIEW_PAIR=1 MAP_REVIEW_QUALITY=detail node "$PERF/management-review.cjs" \
      "$1" "$QA/g.json" "$QA/$2/abertura-$suffix"
  done
  CLOCK_CYCLES=20 review_clock "$1" "$2" ciclos-medidos cost detail
  CLOCK_CYCLES=20 review_clock "$1" "$2" ciclos-fluidity cost fluidity
  CLOCK_CYCLES=20 review_clock "$1" "$2" ciclos-ultra cost ultra-realistic
  CLOCK_CYCLES=20 CLOCK_GC=1 review_clock "$1" "$2" gc cost detail
}

measure_clock 4811 controle
measure_clock 4826 final

# Se a cadência do navegador mudar, repita o controle sem substituir a
# medição inicial. Primeiro colha 120 intervalos em uma aba vazia.
CLOCK_CYCLES=20 CLOCK_EMPTY_PROBE=1 review_clock 4811 controle-energia ciclos-medidos cost detail

review_idle() {
  local profile
  profile=$(mktemp -d "$QA/chrome.XXXXXXXX")
  "$CHROME" --no-first-run --no-default-browser-check --disable-extensions \
    --disable-background-networking --disable-sync --disable-component-update \
    --user-data-dir="$profile" --headless --remote-debugging-port=0 about:blank \
    > "$profile/chrome.log" 2>&1 &
  local pid=$!
  for n in {1..100}; do
    test -s "$profile/DevToolsActivePort" && break
    sleep 0.1
  done
  export MAP_IDLE_CDP=$(head -1 "$profile/DevToolsActivePort")
  review_clock "$1" "$2" idle idle detail
  kill "$pid" 2>/dev/null || true
  unset MAP_IDLE_CDP
}

review_idle 4811 controle
review_idle 4826 final
for scenario in check off mobile webkit journey; do
  review_clock 4826 final "$scenario" "$scenario" detail
done
for q in detail ultra; do
  node "$PERF/dusk-touch.cjs" 4826 "$QA/g.json" "$QA/final/gesto-$q" "$q"
  node "$PERF/ultra-weather.cjs" 4826 "$QA/g.json" "$QA/final/clima-$q" "$q"
done
node "$PERF/park-release-smoke.cjs" 4827 "$QA/g.json"
PARK_SOFTWARE_GPU=1 node "$PERF/park-release-smoke.cjs" 4827 "$QA/g.json"
~~~

O ensaio por software em SwiftShader usa 1024 × 640, movimento reduzido e espera o fim do carregamento secundário. Pode levar minutos. Use os tempos colhidos em hardware para o relatório de desempenho.

## Calibração privada

Defina `ADMIN`, `STREET`, `HIGHLIGHTS` e `SCREEN` com os quatro caminhos autorizados, respectivamente IMG_2712, IMG_2714, IMG_2710 e IMG_2716. A ordem depende da função visual. A versão entregue usa as máscaras produzidas no mesmo processo de geração. O arquivo de saída para repetição fica fora de `public`.

~~~bash
python3 "$PERF/dusk-field.py" "$ADMIN" "$STREET" "$QA/fotos" "$QA/park-dusk-v1.webp"
cmp "$QA/park-dusk-v1.webp" public/maps/materials/park-dusk-v1.webp
python3 "$PERF/dusk-metrics.py" "$QA" "$ADMIN" "$STREET" "$HIGHLIGHTS" "$SCREEN"
node "$PERF/light-clock-report.cjs" "$QA" "$QA/resumo" --dusk
~~~

Um codificador WebP de versão diferente pode gerar outros bytes para o mesmo conteúdo. O ensaio também compara SHA-256 dos canais RGBA após decodificação e verifica `NoColorSpace` e mipmaps. Preserve em local privado `QA/fotos`, as pranchas com fotografias e os originais. A revisão no repositório contém apenas estatísticas e capturas do cenário demonstrativo.
