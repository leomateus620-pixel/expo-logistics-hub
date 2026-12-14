#!/bin/sh
# Same read-only account and geometry on both local production builds. Use
# a fresh browser for each build, then reload within the same cache partition.
set -eu
base=${1:?baseline port}
candidate=${2:?candidate port}
inventory=${3:?inventory JSON}
out=${4:?output directory}
count=${5:-5}
mkdir -p "$out"
for quality in ${QUALITIES:-detail auto fluidity}; do
  i=${FIRST:-1}
  while [ "$i" -le "$count" ]; do
    names="control candidate"
    if [ $((i % 2)) = 0 ]; then names="candidate control"; fi
    for name in $names; do
      port=$base
      if [ "$name" = candidate ]; then port=$candidate; fi
      path="$out/$quality/$(printf '%02d' "$i")-$name"
      mkdir -p "$path"
      printf '%s  %s  %s  %02d\n' "$(date -u '+%FT%TZ')" "$quality" "$name" "$i"
      MAP_REVIEW_QUALITY="$quality" MAP_REVIEW_PAIR=1 node "$(dirname "$0")/management-review.cjs" \
        "$port" "$inventory" "$path" > "$path/server.log" 2>&1 || {
          tail -12 "$path/server.log"
          exit 1
        }
    done
    i=$((i+1))
  done
done
