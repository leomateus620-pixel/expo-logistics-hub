# Como repetir a revisão local

Use as ferramentas da ponta da PR nas duas compilações. Execute tudo na raiz, com Node 24.24, dependências de `npm install`, Chrome estável, Playwright 1.62.1 com WebKit, sharp 0.35.6 e FFmpeg com drawtext e libx264. As ferramentas de captura podem ficar em um prefixo externo acessível por NODE_PATH e PLAYWRIGHT_MODULE. A montagem dos vídeos aceita FFMPEG e PARK_FONT. Não há nova dependência do aplicativo.

## Identificação

| Build | Commit no GitHub | SHA-256 do HTML | SHA-256 do manifesto Vite |
|---|---|---|---|
| Base | d873d0c883 | d2ee0ff17f92fdd1eaed5f13091043b02abbe6c274a038479e38a504f9f9685b | 245a741e4344a0de96d2bfcdc022846292facb0ef7c3a9d66fb002d0d1eb975a |
| Candidata | 393f5974 | c7a488fe4ca47ec9bf552dd4ec44606ed69c3328d28782425ba802842e219873 | 45c8218e696b1b8552bad187422e6651039011014fa4b94506306266cbf534d7 |

O identificador local da captura foi `07a7a6c4e53352d8ecafe9b19d625b260c7c96d3`. A publicação dos commits pelo conector GitHub alterou os IDs de commit. A árvore Git do build local e de `393f5974` é **256eb6cb653fbcfa15be2768857c3fa8df7b682d** nas duas cópias. Os commits seguintes contêm somente ferramentas, cenários de teste e provas. Os hashes de saída identificam o que foi servido neste ensaio. Caminhos, ambiente e toolchain podem mudar o empacotamento.

- Gestão, SHA-256 `555fdb874e0af1b336089d62b24ce5bdd82297de409a5acd3116f4fa1adde567`. São 1.578 entidades, 1.466 lotes, 913 disponíveis, 229 vendas em aberto, 210 vendidos e 114 bloqueados. Cessões usam uma prova independente.
- Parque Completo, SHA-256 `d7d61fab68a22622d2c907a8218b6cacd7768f5a59e64b8fc4aa4f4cb4ad3019`. A fonte saneada contém 264 lotes externos e 1.145 módulos. O servidor exclui o P7 do manifesto. Só se pode entrar nos pavilhões autorizados.
- Todos os dados são locais. A Gestão simula a sessão e o PostgREST. A publicação usa contexto anônimo, resolução do domínio para loopback no Chrome e RPCs filtradas pela projeção. O servidor emula remoção de escopo e erros. Nenhuma credencial de produção é necessária. A prova de interface não certifica as políticas de um banco remoto.

## Preparar e medir

Em Bash, com as portas locais 4781 e 4784 livres, mantenha o shell aberto até acabar. As pastas de saída são temporárias. Não aponte as ferramentas para uma implantação real.

```bash
set -eu
export QA="$(mktemp -d)"
export S=scripts/commercial-map-performance P=scripts/public-park
export PARK_FIXTURE="$QA/p.json" MAP_QA_LOCAL_SESSION=1 PARK_CANDIDATE_PORT=4784
export PARK_URL=http://127.0.0.1:4784 PARK_TEST_OUTPUT="$QA/functional"
mkdir -p "$PARK_TEST_OUTPUT" "$QA/out"
node_modules/.bin/vite-node "$S/review-inventory.ts" "$QA/g.json"
node_modules/.bin/vite-node "$P/fixtures.ts" "$PARK_FIXTURE"
shasum -a 256 "$QA/g.json" "$QA/p.json"
compile_park_revision() {
  local revision="$1" name="$2" src="$QA/source-$2"
  mkdir -p "$src"
  git archive "$revision" | tar -x -C "$src"
  ln -s "$PWD/node_modules" "$src/node_modules"
  (cd "$src" && VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build -- --manifest --outDir "$QA/$name")
  printf '{"revision":"%s"}\n' "$(git rev-parse "$revision")" > "$QA/$name/qa-build-manifest.json"
}
compile_park_revision d873d0c883 base
compile_park_revision 393f5974 final
node "$P/preview.cjs" "$QA/base" "$PARK_FIXTURE" 4781 & base_pid=$!
node "$P/preview.cjs" "$QA/final" "$PARK_FIXTURE" 4784 & final_pid=$!
trap 'kill "$base_pid" "$final_pid" 2>/dev/null || true' EXIT
bash "$S/management-pairs.sh" 4781 4784 "$QA/g.json" "$QA/pairs"
PARK_REVIEW_COMPLETE=1 node "$P/review-series.cjs" 4781 4784 "$QA/public-series.json" 10
node "$S/park-pair-summary.cjs" "$QA" "$QA/out"
```

Cada par inverte a ordem. A Gestão abre um navegador novo por versão. A publicação cria um contexto novo por versão no mesmo processo. A segunda entrada mantém o contexto e o cache HTTP. Caches de SO e do driver continuam aquecidos. Sem service worker. Não execute Vitest, gravação ou outra instância de teste durante essas séries. Os scripts param diante de uma asserção inválida. Guarde os logs de interrupções junto aos resultados.

## Controles independentes

```bash
for port in 4781 4784; do
  for stage in immediate prewarmed; do
    MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_PORTAL=$stage node "$S/management-review.cjs" "$port" "$QA/g.json" "$QA/portal-$port-$stage"
  done
  for tier in LOW MEDIUM HIGH ULTRA; do
    PARK_SKIP_SECTORS=1 PARK_ISOLATION_TIER=$tier node "$S/render-isolation.cjs" "$port" "$QA/isolation-$port-$tier.json"
  done
  PARK_CANDIDATE_PORT=$port PARK_MEMORY_CYCLES=10 PARK_MEMORY_LIST=1 PARK_TEST_OUTPUT="$QA/memory-$port" node "$P/memory-cycles.cjs"
done
PARK_MOBILE_CPU=1 node "$P/review-series.cjs" 4781 4784 "$QA/mobile.json" 1
node "$P/e2e.cjs"
node "$P/webkit-touch.cjs" 4784 "$PARK_FIXTURE" "$QA/webkit.json"
PARK_OUTPUT="$QA/weather" node "$S/park-weather.cjs"
BOOT_OUTPUT="$QA/boot" BOOT_EXPECT_READY=1 BOOT_BASE_URL="$PARK_URL" node "$S/boot-readiness.cjs"
VISIT_OUTPUT="$QA/visit" VISIT_BASE_URL="$PARK_URL" node "$S/visit-smoke.cjs"
STARTUP_LOCAL_SESSION=1 STARTUP_ROUNDS=1 STARTUP_CASES=reopen STARTUP_TIER=HIGH STARTUP_APPEARANCE=warm-natural STARTUP_PRESENTED_GESTURE=1 STARTUP_OUTPUT="$QA/startup" STARTUP_BASE_URL="$PARK_URL" node "$S/startup-matrix.cjs"
PARK_FAIL_METAL=1 node "$S/park-material-review.cjs" 4784 "$QA/g.json" "$QA/failed-metal"
for mode in touch slow-import fallback; do
  node "$S/management-continuity.cjs" 4784 "$QA/g.json" "$QA/management" "$mode"
done
```

## Imagens e gravações

A câmera de laboratório é definida em `park-material-review.cjs`. Ela usa FOV da cena e alvos fixos, relaxa os limites de órbita para as vistas baixas e coleta os raios no espaço da página. Mantenha o perfil Natural quente, dia e HIGH. As sementes procedurais vêm dos mesmos códigos e funções determinísticas da cena. Animações de interface e o instante de captura não são idênticos entre builds. O teste de navegação com busca, arraste, roda e consulta usa os limites normais da aplicação.

```bash
for port in 4781 4784; do
  m=m0
  p=p0
  if [ "$port" = 4784 ]; then m=mfinal; p=pfinal; fi
  MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_PROFILE=1 MAP_REVIEW_CAPTURE=1 node "$S/management-review.cjs" "$port" "$QA/g.json" "$QA/$m"
  PARK_VIDEO=1 PARK_REVIEW_REVISION=1 node "$P/render-review.cjs" "$port" "$QA/$p"
  node "$S/park-material-review.cjs" "$port" "$QA/g.json" "$QA/lab-$port"
  PARK_PASSES=1 node "$S/park-material-review.cjs" "$port" "$QA/g.json" "$QA/passes-$port"
  PARK_VIDEO=1 node "$S/park-material-review.cjs" "$port" "$QA/g.json" "$QA/video-$port"
  HATCH_QA=1 node "$S/render-isolation.cjs" "$port" "$QA/hatch-$port.json"
  MAP_REVIEW_CASES=percurso MAP_REVIEW_TOUR=1 node "$S/management-continuity.cjs" "$port" "$QA/g.json" "$QA/tour-$port" desktop
done
MAP_REVIEW_VIDEO=1 node "$S/management-continuity.cjs" 4784 "$QA/g.json" "$QA/management" desktop
MAP_REVIEW_VIDEO=1 MAP_REVIEW_CASES=pavilhao-B5-2 node "$S/management-continuity.cjs" 4781 "$QA/g.json" "$QA/management-base" desktop
node "$S/park-hatch-review.cjs" "$QA" "$QA/out"
node "$S/park-review-video.cjs" "$QA" "$QA/out"
```

Para reconstruir o ensaio intermediário anterior à luz e à correção final do vidro, use uma cópia temporária da primeira revisão visual. A coluna intermediária é uma referência de desenvolvimento. Não participa das séries de tempo.

```bash
compile_park_revision 290a06f7 art
f=src/features/commercial-map
for file in components/canvas/CommercialMapEnvironment.tsx components/canvas/CommercialTreeLayer.tsx utils/internalTreeVisuals.ts; do
  git show "d873d0c883:$f/$file" > "$QA/source-art/$f/$file"
done
(cd "$QA/source-art" && VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build -- --manifest --outDir "$QA/material")
node "$P/preview.cjs" "$QA/material" "$PARK_FIXTURE" 4782 & mat_pid=$!
node "$S/park-material-review.cjs" 4782 "$QA/g.json" "$QA/lab-mat"
kill "$mat_pid"
node "$S/park-review-boards.cjs" "$QA" "$QA/out"
```

Os painéis de toque e clima são opcionais em `park-review-boards.cjs` com PARK_CONTROLS=1. Para as telas adicionais use somente o PostgreSQL local descartável da [prova de cessões](../cessions-2028/README.md) e a prévia de gastronomia com CESSION_REVIEW=1. A base de teste precisa das fixtures de pontos de alimentação e Stallonne. Com a prévia na porta 5196 execute `CESSION_QA_OUTPUT="$QA/cessions" node scripts/cessions/browser-qa.mjs --map-only` e `node scripts/gastronomy/site-points-browser-qa.mjs "$QA/points-final" --map-only`. Os dois aceitam PLAYWRIGHT_PATH. O roteiro de mapa não registra pedidos.

Para conferir o cliente de distribuição, rode `npm run build -- --outDir "$QA/release"` sem a variável de diagnóstico, sirva com o mesmo preview na porta 4785 e rode `node "$S/park-release-smoke.cjs" 4785 "$QA/g.json"`. As sondas de shader, captura e contadores ficam fora do pacote de produção.

## Repetições instrumentadas

Para separar o uso de memória por tipo do V8, repita `memory-cycles.cjs` com PARK_MEMORY_TYPES=1, PARK_MEMORY_LIST=1, PARK_MEMORY_CYCLES=10 e outra pasta em PARK_TEST_OUTPUT. A sonda reduz o snapshot em memória nos ciclos 2, 5 e 10. Os totais são tamanhos próprios dos nós, sem as strings e as referências internas da página. Usar o profiler muda o custo do ciclo. Não use essa execução para cronometrar a entrada.

Os ensaios de GPU iniciaram pela candidata e depois pela base. Para a segunda coleta em HIGH e ULTRA use primeiro a porta 4781 e depois a 4784 em cada perfil. Calcule a mediana de p50 dos blocos válidos em cada versão e condição. Não misture as medições de isolamento com as séries de interação.
