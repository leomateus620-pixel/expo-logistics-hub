#!/usr/bin/env bash
# Run from the repository root. Only the "serve" subcommand writes to a build.
# See docs/validation/arquitetura-diurna for preparation and device limitations.
set -euo pipefail
step=${1:?prepare, serve, entries, public, motion, mobile, webkit, shots, scales, pole or all}
out=${2:?temporary results directory}
base=${3:-4831}
candidate=${4:-4841}
scripts=scripts/commercial-map-performance
park=scripts/public-park
mkdir -p "$out"
out=$(cd "$out" && pwd)
fixture="$out/g.json"
export PARK_FIXTURE="$out/p.json"

if [[ $step == prepare ]]; then
  tsx=node_modules/.bin/tsx
  [[ -x $tsx ]] || tsx=tsx
  "$tsx" "$scripts/review-inventory.ts" "$fixture"
  "$tsx" "$park/fixtures.ts" "$PARK_FIXTURE"
  "$tsx" "$scripts/daylight-inventory.ts" "$out"
  exit
fi
if [[ $step == serve ]]; then
  # $3 = disposable copy of Nitro's output. $4 = localhost port.
  dir=$(cd "${3:?build folder}" && pwd)
  node --input-type=module - "$dir" <<'JS'
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const dir = process.argv[2];
const {default: worker} = await import(pathToFileURL(dir + '/server/index.mjs'));
for (const route of ['mapa-comercial','parque-completo']) {
  const res = await worker.fetch(new Request('http://127.0.0.1/' + route), {});
  if (!res.ok) throw Error(String(res.status));
  const doc = route === 'mapa-comercial' ? 'index.html' : 'parque-completo.html';
  writeFileSync(dir + '/public/' + doc, await res.text());
}
JS
  exec node "$park/preview.cjs" "$dir/public" "$PARK_FIXTURE" "${4:?port}"
fi
[[ $step =~ ^(entries|public|motion|mobile|webkit|shots|scales|pole|all)$ ]] || exit 2
[[ $base =~ ^[0-9]+$ && $candidate =~ ^[0-9]+$ && $base != "$candidate" ]] || exit 2
[[ -s "$fixture" && -s "$PARK_FIXTURE" ]] || { echo 'Run prepare first' >&2; exit 1; }

function report_section() {
  node "$scripts/daylight-report.cjs" "$out" "$out" "$1"
}
function select_port() {
  if [[ $1 == base ]]; then port="$base"; else port="$candidate"; fi
}
function pair_order() {
  if (( $1 % 2 )); then order='base candidate'; else order='candidate base'; fi
}
if [[ $step == entries || $step == all ]]; then
  for round in {1..10}; do
    pair_order "$round"
    for quality in detail auto fluidity; do
      for rev in $order; do
        select_port "$rev"
        MAP_REVIEW_SELECTION=1 MAP_REVIEW_PAIR=1 MAP_REVIEW_QUALITY="$quality" \
          node "$scripts/management-review.cjs" "$port" "$fixture" "$out/management/$quality-$round-$rev"
      done
    done
  done
  report_section entries
fi
if [[ $step == public || $step == all ]]; then
  for profile in desk mobile; do
    cpu=0
    if [[ $profile == mobile ]]; then cpu=1; fi
    PARK_MOBILE_CPU=$cpu node "$park/review-series.cjs" "$base" "$candidate" "$out/park-$profile.json" 10
  done
  report_section publicEntries
fi
if [[ $step =~ ^(motion|mobile|webkit|all)$ ]]; then
  flight=motion
  qualities=(detail auto fluidity ultra-realistic)
  # Optional runs have separate files. Neither substitutes for physical
  # mobile hardware. 'all' keeps the portable desktop comparison.
  if [[ $step == mobile ]]; then
    export MAP_REVIEW_MOBILE=1
    flight=mobile
    qualities=(auto fluidity)
  elif [[ $step == webkit ]]; then
    export ENGINE=webkit
    flight=webkit
    qualities=(auto)
  fi
  for round in 1 2 3; do
    pair_order "$round"
    for quality in "${qualities[@]}"; do
      for rev in $order; do
        select_port "$rev"
        node "$scripts/daylight-flight.cjs" "$port" "$fixture" "$out/$flight/$quality-$round-$rev" "$quality" motion
      done
    done
  done
  report_section "$flight"
fi
if [[ $step == shots || $step == all ]]; then
  for rev in base candidate; do
    select_port "$rev"
    COST=1 SITES="$out/sitios.json" node "$scripts/daylight-review.cjs" "$port" "$fixture" "$out/cost-$rev" detail
  done
  report_section shots
fi
if [[ $step == scales || $step == all ]]; then
  for rev in base candidate ultra; do
    select_port "$rev"
    quality=detail
    if [[ $rev == ultra ]]; then quality=ultra-realistic; fi
    POSES='^telhado-' SITES="$out/telhados.json" node "$scripts/daylight-review.cjs" "$port" "$fixture" "$out/$rev" "$quality"
  done
  node "$scripts/daylight-panels.cjs" "$candidate" "$fixture" "$out/panels"
  python3 "$scripts/daylight-scales.py" "$out" > "$out/modulos.csv"
fi
if [[ $step == pole || $step == all ]]; then
  for rev in base candidate; do
    select_port "$rev"
    node "$scripts/daylight-pole.cjs" "$port" "$fixture" "$out/pole" "$rev"
  done
  { cat "$out/pole/base.csv"; tail -n +2 "$out/pole/candidate.csv"; } > "$out/haste.csv"
fi
