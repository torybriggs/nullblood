#!/bin/sh
# The full measurement: three rounds, each size one time in a round. bench/worlds/rounds.sh FILE [--chrome]
# Each call has the GPU alone for less than a minute, so other work on this Mac goes on between two calls.
set -eu
cd "$(dirname "$0")/../.."
out=$1; shift
for round in 1 2 3; do
  for job in 'wide 64 1024 4096' 'wide 16384 65536 262144' 'vast 4 8 16' 'vast 32 64' 'vale 4 8 16' 'vale 32 64' 'paintings 16 64 256'; do
    # shellcheck disable=SC2086
    tools/gpu node bench/worlds/run.mjs $job --seconds 5 --out "$out" "$@"
  done
done
