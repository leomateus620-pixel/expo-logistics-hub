# Reproduzir a revisão do parque

O ensaio usa duas cópias descartáveis de builds de produção do TanStack Start com as mesmas marcações de desempenho ativadas. Os dois servidores escutam em loopback. Os cenários de Gestão interceptam as consultas com os mesmos dados sintéticos. O Parque Completo usa seu próprio inventário de teste. Os comandos não criam pedidos, publicam o projeto ou acessam contas de operadores.

## Preparar dois builds

Execute na raiz da PR, com ambiente limpo e dependências do `bun.lock`. A base é `ea5b10ff488b163fffbbb3135f33461bba96abad`. Para um comparativo contra outra revisão, altere a variável e guarde o SHA com os resultados. Reserve alguns GB se incluir PNGs e vídeos. Os comandos abaixo usam Bash, Node 24, npm e Bun. O diretório de saída deve ficar fora do repositório.

```bash
set -euo pipefail
BASE=ea5b10ff488b163fffbbb3135f33461bba96abad
OUT=$(mktemp -d)
S=scripts/commercial-map-performance
BENCH="$S/daylight-bench.sh"
PORT=4843
FIXTURE="$OUT/g.json"

# Ferramentas de revisão, sem entradas adicionais no package.json da aplicação
npm install --prefix "$OUT/qa" playwright@1.62.1 tsx@4.23.16
export PLAYWRIGHT_MODULE="$OUT/qa/node_modules/playwright"
export PATH="$OUT/qa/node_modules/.bin:$PATH"
python3 -m venv "$OUT/qa-python"
source "$OUT/qa-python/bin/activate"
python3 -m pip install numpy==2.3.5 pillow==13.0.0

mkdir "$OUT/source"
git archive "$BASE" | tar -xf - -C "$OUT/source"
(
  cd "$OUT/source"
  bun install --frozen-lockfile
  VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build
  cp -R .output "$OUT/before"
)
bun install --frozen-lockfile
VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build
cp -R .output "$OUT/after"

bash "$BENCH" prepare "$OUT"
bash "$BENCH" serve "$OUT" "$OUT/before" 4831 >"$OUT/base.log" 2>&1 &
BEFORE=$!
bash "$BENCH" serve "$OUT" "$OUT/after" "$PORT" >"$OUT/pr.log" 2>&1 &
AFTER=$!
trap 'kill "$BEFORE" "$AFTER" 2>/dev/null || true' EXIT
curl -fsS --retry-connrefused --retry 10 http://127.0.0.1:4831/mapa-comercial -o /dev/null
curl -fsS --retry-connrefused --retry 10 "http://127.0.0.1:$PORT/mapa-comercial" -o /dev/null
```

Os scripts usam o canal `chrome` instalado localmente. Para executar a parte opcional de WebKit, instale o navegador da mesma versão de Playwright com `playwright install webkit`. Use Chrome e WebGL2 com aceleração para comparar com os números desta revisão. No ensaio, Node 24.24, tsx 4.23.16, Python 3.12, NumPy 2.3.5 e Pillow 13 estavam disponíveis fora do pacote entregue ao navegador. O comando `serve` grava o HTML das duas rotas nas cópias de `.output`. Não o aponte para um diretório publicado.

## Cronometrar antes de gravar

Mantenha alimentação, monitor, taxa de atualização, política de energia e carga de outras abas iguais. Não rode Vitest, um segundo navegador de teste ou um codificador durante a série. Para o caminho rápido execute apenas `shots` com os mesmos parâmetros. Para obter a série integral use os comandos abaixo.

```bash
bash "$BENCH" all "$OUT" 4831 "$PORT"
bash "$BENCH" mobile "$OUT" 4831 "$PORT"
bash "$BENCH" webkit "$OUT" 4831 "$PORT"
```

Cada seção também funciona sozinha. `all` chama `entries`, `public`, `motion`, `shots`, `scales` e `pole`. A ordem se alterna na Gestão. Na primeira rodada a base vem antes da PR. Na seguinte a PR vem primeiro. As medições `mobile` e `webkit` são independentes. Cada repetição completa deve usar outra pasta. Mantenha as amostras extremas e os erros da primeira tentativa ao investigar uma diferença.

| Arquivo | Como ler |
|---|---|
| `gestao.csv` | Dez pares por qualidade e cache. `firstGestureMs` parte da navegação e termina no quadro do arrasto aceito. `dragMs` isola o gesto. `highlightMs` começa no clique nativo e termina no desenho da instância de seleção. `sheetMs` e `priceMs` incluem a apresentação da ficha e do preço sintético. Os tempos de preparação vêm das marcas do próprio mapa. Há etapas sobrepostas. |
| `parque-publico.csv` | Dez pares por viewport e cache. O destino do toque é projetado no canvas. A série pública separa exibição do detalhe e duração da consulta simulada. |
| `percurso.csv`, `trechos.csv` | Três pares de 60 s por perfil. `p50`, `p95`, `p99` e `worst` são intervalos em ms. `rafControlP50` é a cadência de controle no navegador. `submission` mede o envio em CPU. As consultas de GPU são esparsas e podem incluir espera na fila. Se não houver suporte, a célula fica vazia. Os sufixos `-celular` e `-webkit` identificam os ensaios complementares. |
| `vistas.csv`, `cameras.csv` | Uma pose por câmera com posição, alvo, quaternion, campo de visão, projeção, planos de recorte, buffer e DPR. O comparador exige igualdade de câmera e inventário. Separa chamadas de cor e profundidade, CPU e GPU, com e sem atualização de sombra. Os bytes por material são uma estimativa das texturas acessíveis, com faces e mipmaps. Não representam toda a memória do processo ou do driver. |
| `modulos.csv` | Período de repetição em centímetros nas duas direções das águas. A régua é projetada sobre a malha. Painéis de controle separam alvenaria, chapa e paginação do piso. |

As 130 câmeras de inspeção incluem 84 vistas de conjunto, acessos e fachadas, além de uma câmera para cada uma das 46 construções da avenida. O gerador lança raios de teste contra os volumes das paredes, troncos e copas para escolher um ponto de vista livre. As duas versões usam o mesmo arquivo de poses. Essa comparação isola a geometria. A navegação manual é exercitada nos ensaios funcionais.

Em `haste.csv`, a câmera vertical usa um plano isolado com uma haste quadrada de 12 cm de lado e 3 m de altura. A projeção usa a direção da luz em coordenadas de mundo obtida pela diferença entre a posição da fonte e seu alvo. O segundo quadro mantém todos os objetos e liga a projeção da haste. A máscara considera pixels cuja diferença no canal verde supera metade do pico. O comprimento usa o ponto mais distante no sentido da sombra e desconta a meia largura projetada da haste. O centróide permite conferir o sentido. A sequência inclui o sol de cada build, 50° com o azimute original, 60° com o azimute oblíquo e a direção inversa.

O ensaio de entrada reaproveita o perfil do navegador no segundo acesso de cada par. O servidor é local e a sessão é simulada. O tamanho informado em `initiatedTransferBytes` soma o tamanho de transferência registrado para requisições iniciadas até o gesto. Inclui cabeçalhos disponíveis na API Resource Timing e recursos que terminaram depois do gesto. O valor serve para comparar builds no mesmo ambiente.

## Rever fachadas e materiais

```bash
python3 "$S/daylight-fit.py" "$OUT/fachadas.json" "$OUT/photo"
for server in 4831 "$PORT"; do
  POSES='^F[012]' SITES="$OUT/photo/shots.json" \
    node "$S/daylight-review.cjs" "$server" "$FIXTURE" "$OUT/fotos-$server" detail
  for study in neutral diffuse; do
    STUDY="$study" SITES="$OUT/sitios.json" \
      node "$S/daylight-review.cjs" "$server" "$FIXTURE" "$OUT/$study-$server" detail
  done
  node "$S/daylight-public.cjs" "$server" "$OUT"
done
python3 "$S/daylight-luminance.py" "$OUT/cost-base/arvoredo-sombra.png" \
  "$OUT/cost-candidate/arvoredo-sombra.png" >"$OUT/luz.csv"
```

`daylight-fit.py` usa coordenadas marcadas nas fotos originais sem recorte e escreve `ajuste.csv`, `marcos.csv` e `shots.json`. A largura de normalização é o trecho visível indicado em pixels em `ajuste.csv`. As fotos não são necessárias para repetir o cálculo. Para incluir o controle F25 na medição de luz, passe como terceiro argumento a pasta extraída do kit que contém `Referencias/`. O código aplica o perfil ICC antes de linearizar o sRGB.

`STUDY=neutral` aplica um material cinza de rugosidade 0,8 para inspecionar silhuetas e recuos. `STUDY=diffuse` reduz a contribuição direcional a 12% e multiplica a hemisférica por 2,2. São controles locais de diagnóstico. Para repetir uma vista em outras qualidades use `POSES='^(Q2|P5|arena|arvoredo-sombra)$'` e troque o último argumento do comando de revisão por `auto`, `fluidity` ou `ultra-realistic`. A câmera, os controles de luz e os contadores de ensaio ficam nos scripts.

## Verificar interação e recuperação

```bash
for action in walk trees cycles; do
  CYCLES=20 node "$S/daylight-cycles.cjs" "$PORT" "$FIXTURE" "$OUT/$action" "$action"
done
node "$S/daylight-cycles.cjs" 4831 "$FIXTURE" "$OUT/filters-base" filters
node "$S/daylight-cycles.cjs" "$PORT" "$FIXTURE" "$OUT/filters-candidate" filters
for ultra in 0 1; do
  ULTRA=$ultra node "$S/daylight-cycles.cjs" "$PORT" "$FIXTURE" "$OUT/soleiras-$ultra" approaches
done
for touch in 0 1; do
  for ultra in 0 1; do
    TOUCH=$touch ULTRA=$ultra node "$S/daylight-cycles.cjs" "$PORT" "$FIXTURE" \
      "$OUT/alturas-$touch-$ultra" heights
  done
done
for profile in detail ultra; do
  SIZES=1366x768,390x844 PAVILIONS=B1,B2,B3,B4,B5,B6,B8,B10 \
    node "$S/ultra-functional.cjs" "$PORT" "$FIXTURE" "$OUT/plantas-$profile" "$profile"
  for version in base candidate; do
    server=$PORT
    if [[ $version == base ]]; then server=4831; fi
    for touch in 0 1; do
      MAP_REVIEW_SALES=1 TOUCH=$touch node "$S/ultra-commerce.cjs" "$server" "$FIXTURE" \
        "$OUT/vendas-$version-$profile-$touch" "$profile"
    done
  done
done
node "$S/ultra-recovery.cjs" "$PORT" "$FIXTURE" "$OUT/recovery"
CYCLES=20 REDUCED=1 RAIN=0 node "$S/ultra-lifecycle.cjs" "$PORT" "$FIXTURE" "$OUT/life"
node "$S/daylight-report.cjs" "$OUT" "$OUT" interactions
for kind in shots journey; do
  node "$S/light-clock-review.cjs" "$PORT" "$FIXTURE" "$OUT/clock-$kind" "$kind" detail
done
PARK_CANDIDATE_PORT="$PORT" PARK_FIXTURE="$OUT/p.json" node "$S/ultra-public.cjs" "$OUT/scopes.json"
PARK_CANDIDATE_PORT="$PORT" PARK_FIXTURE="$OUT/p.json" PARK_TEST_OUTPUT="$OUT/public" \
  node scripts/public-park/e2e.cjs
```

A etapa `interactions` confere os identificadores, textos e subtotais no servidor local e grava apenas os resultados sintéticos em `consulta-simulada.csv`. A opção `MAP_REVIEW_SALES=1` marca e desmarca o ponto na ficha. O teste termina antes de adicionar ao carrinho. O arquivo `legenda.csv` compara os totais, as áreas e os estados da legenda por segmento. As outras tabelas dessa etapa são `plantas.csv` para as visitas aos pavilhões, `alturas.csv` para a seleção em quatro níveis, `soleiras.csv` para os raios junto à calçada e `estabilidade.csv` para os ciclos de luz e Ultra.

Para gravar as duas trajetórias, use FFmpeg no PATH ou defina `FFMPEG` com o caminho do executável. Essa captura avança a câmera em passos de 1/30 s e **não mede FPS**.

```bash
for server in 4831 "$PORT"; do
  node "$S/daylight-flight.cjs" "$server" "$FIXTURE" "$OUT/movie-$server" detail movie
done
npm run typecheck
npm test -- --maxWorkers=3 --testTimeout=60000
npm run build
node scripts/spatial-cleanup/generate.cjs --check
```
