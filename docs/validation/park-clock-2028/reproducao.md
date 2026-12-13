# Como conferir o relógio na Gestão

Use os scripts da ponta da PR para testar as duas revisões. Os ensaios usam a aplicação React em builds Vite de produção servidos em loopback. A sessão da Gestão, o inventário, os vínculos e os preços são de laboratório. As respostas do Parque Completo aplicam a projeção anônima. Não use credenciais, cópias do banco ou tokens de produção.

## Ambiente e identificação

As compilações usaram o mesmo lockfile e dependências de `npm install`. React 18.3.1, Vite 5.4.19, React Three Fiber 8.17.10 e Three.js 0.170.0. Na bancada, Node 24.24.0, Chrome estável, Playwright 1.62.1 com WebKit, sharp 0.35.6 e FFmpeg com libx264. Playwright e sharp precisam estar disponíveis para os scripts via resolução de módulos do Node. Podem ser instalados em um prefixo temporário fora do projeto.

| Artefato servido localmente | Revisão do aplicativo | SHA-256 de index.html | SHA-256 do manifesto Vite |
|---|---|---|---|
| Base com diagnóstico | d137aa810 | d3eb3589091a8e9d78afa4d5ff3d5ef4a3336322107c839dafc0e5597598b508 | b2a57c69411917e252afc633e35e6f910ed7dc57ff71246db42f58c6701b57f6 |
| Candidata com diagnóstico | 24bef08f8 | 09894b7d87ec976aed6bcca49688f7ce0ea2dc3c2d9bb094e0e2980eaf0e5d0b | 1653606b5ddd9a13fdc6ed8bff0388121eb39d4623741d954e7355855554c94a |
| Candidata sem diagnóstico | 24bef08f8 | 5bf74b8599dad8bbe0afc2c040d4fc8af4d7fe0a72b4f008170790fb602fbdb9 | 371057dae3bb0ab3d45f46fa195298fef8fe7123d00a51944aefead63eacfe4d |

O código de produto é o de `24bef08f89eeee58fad05efa9a6f8ac594e26d64`. Os commits seguintes contêm QA e documentação. O hash do inventário da Gestão é `555fdb874e0af1b336089d62b24ce5bdd82297de409a5acd3116f4fa1adde567`. O da projeção pública é `d7d61fab68a22622d2c907a8218b6cacd7768f5a59e64b8fc4aa4f4cb4ad3019`. A situação é determinística. O ensaio `journey` atribui uma cessão ao Q-D-04 exclusivamente na cópia em memória do navegador de QA.

## Preparação

Execute os blocos na raiz da PR, na mesma sessão Bash, com as portas 4791, 4802 e 4803 livres. A pasta temporária guarda as capturas nativas e os resultados. O servidor de QA local emula a publicação no Chrome com resolução de nome para 127.0.0.1.

```bash
set -eu
export QA="$(mktemp -d)"
export S=scripts/commercial-map-performance P=scripts/public-park
export R="$QA/review" D="$QA/evidencia" PARK_FIXTURE="$QA/p.json"
mkdir -p "$R" "$D"
node_modules/.bin/vite-node "$S/review-inventory.ts" "$QA/g.json"
node_modules/.bin/vite-node "$P/fixtures.ts" "$PARK_FIXTURE"
shasum -a 256 "$QA/g.json" "$QA/p.json"

build_clock() {
  local revision="$1" name="$2" folder="$QA/source-$2"
  mkdir -p "$folder"
  git archive "$revision" | tar -x -C "$folder"
  ln -s "$PWD/node_modules" "$folder/node_modules"
  (cd "$folder" && VITE_COMMERCIAL_MAP_DIAGNOSTICS=true npm run build -- --manifest --outDir "$QA/$name")
}
build_clock d137aa810 base
build_clock 24bef08f8 clock
(cd "$QA/source-clock" && unset VITE_COMMERCIAL_MAP_DIAGNOSTICS && npm run build -- --manifest --outDir "$QA/ready")
node "$P/preview.cjs" "$QA/base" "$PARK_FIXTURE" 4791 & base_pid=$!
node "$P/preview.cjs" "$QA/clock" "$PARK_FIXTURE" 4802 & clock_pid=$!
node "$P/preview.cjs" "$QA/ready" "$PARK_FIXTURE" 4803 & ready_pid=$!
trap 'kill "$base_pid" "$clock_pid" "$ready_pid" 2>/dev/null || true' EXIT
```

## Medir sem capturar

Use uma janela de trabalho sem outras cargas. Cada chamada de `management-review` cria um navegador novo. Os caches do sistema operacional e do driver permanecem entre execuções. A rede de 8 Mb/s de descida, 2 Mb/s de subida e latência de 35 ms aplica-se à série de abertura, com respostas de dados locais. Os testes de transição rodam separadamente e sem esse limitador.

```bash
for q in fluidity detail; do
  node "$S/light-clock-review.cjs" 4791 "$QA/g.json" "$R/control/$q" control "$q"
  node "$S/light-clock-review.cjs" 4802 "$QA/g.json" "$R/cost-$q" cost "$q"
  node "$S/light-clock-review.cjs" 4802 "$QA/g.json" "$R/idle-$q" idle "$q"
done
for i in 1 2 3 4 5; do
  for q in fluidity detail; do
    if (( i % 2 )); then order='base candidate'; else order='candidate base'; fi
    for build in $order; do
      if [[ "$build" = base ]]; then port=4791; else port=4802; fi
      dir="$R/pairs/$q-$i-$build"
      mkdir -p "$dir"
      MAP_REVIEW_QUALITY="$q" MAP_REVIEW_NETWORK=8mbps node "$S/management-review.cjs" "$port" "$QA/g.json" "$dir"
    done
  done
done
```

## Imagens, interações e vídeo

```bash
capture_clock() {
  node "$S/light-clock-review.cjs" "$1" "$QA/g.json" "$R/$2" "$3" "$4" "$5"
}
for look in warm-natural classic; do
  capture_clock 4791 "ref-$look" base detail "$look"
done
capture_clock 4802 shots shots detail warm-natural
capture_clock 4802 classic shots detail classic
for mode in mobile webkit fallback off; do
  capture_clock 4802 "$mode" "$mode" fluidity warm-natural
done
capture_clock 4802 keyboard check detail warm-natural
capture_clock 4802 journey journey detail warm-natural
capture_clock 4802 video video detail warm-natural
ffmpeg -y -i "$R/video/cycle.webm" -an -vf 'fps=25,scale=1280:720:flags=lanczos' -pix_fmt yuv420p -c:v libx264 -threads 2 -crf 24 -movflags +faststart "$D/ciclo.mp4"
MAP_REVIEW_PROGRAMS=1 MAP_REVIEW_CASES='programas-dos-emblemas|atualizar-lote|pavilhao-B1-8|pavilhao-B6-11|perda-de-contexto' \
  node "$S/management-continuity.cjs" 4802 "$QA/g.json" "$R/continuity"
node "$S/park-release-smoke.cjs" 4803 "$QA/g.json"
PARK_CANDIDATE_PORT=4802 PARK_TEST_OUTPUT="$R/public" node "$P/e2e.cjs"
node "$S/light-clock-boards.cjs" "$R" "$D"
node "$S/light-clock-report.cjs" "$R" "$D"
```

A comparação com a base usa seis poses, com qualidade HIGH fixada apenas nas fotos de controle. A posição final efetiva, o alvo, o FOV, o zoom e a exposição estão em [imagem.json](imagem.json). As poses da prancha são fixadas via câmera para repetir a composição. A gravação usa o botão e arrastes reais. Há um reposicionamento de câmera entre a torre e a Rua Brasília.

A prancha opcional [nuvens.webp](nuvens.webp) arquiva o estudo intermediário descartado, anterior à máscara final. O estudo nunca foi o visual da `main`. A versão nova é reproduzível pelos comandos acima. O utilitário de pranchas também aceita como terceiro argumento a pasta de capturas do estudo e rejeita pares com pose, iluminação, exposição ou buffer diferentes. O protótipo e sua textura não integram os recursos distribuídos.

## Testes de código

```bash
npm run typecheck
npm test -- commercialMapSunrise commercialMapLightingTransition commercialMapEnvironment commercialMapNightMode commercialMapSceneEnvironment commercialMapControlRail commercialMapControlIcons commercialMapHydrologicalControls commercialMapVisitSession commercialMapRain commercialMapLightClock commercialMapPreferences commercialMapAmusement commercialMapInterior
npm test -- commercialMapAtmospherePersistence -t 'shares one density field'
for name in base clock; do
  (cd "$QA/source-$name" && npm test) > "$QA/$name-tests.log" 2>&1 || tail -10 "$QA/$name-tests.log"
  grep '^ FAIL ' "$QA/$name-tests.log" | LC_ALL=C sort > "$QA/$name-failures.txt"
done
diff -u "$QA/base-failures.txt" "$QA/clock-failures.txt"
```

O `diff` compara o caminho e o nome integral de cada falha. Confira também o total de erros fora dos testes ao fim de cada arquivo de log.
