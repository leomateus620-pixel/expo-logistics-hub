#!/bin/bash
# Same two local production builds, isolated browser per build, warm reload in place.
set -eu
base=${1:?base port}
candidate=${2:?candidate port}
inventory=${3:?synthetic inventory JSON}
output=${4:?output directory}
for ((i=${5:-1};i<=${6:-10};i++)); do
  order=(base candidate)
  if ((i%2==0)); then order=(candidate base); fi
  for label in "${order[@]}"; do
    port=$base
    if [[ $label == candidate ]]; then port=$candidate; fi
    echo "Round $i $label"
    MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_PAIR=1 node scripts/commercial-map-performance/management-review.cjs \
      "$port" "$inventory" "$output/$i-$label"
  done
done
