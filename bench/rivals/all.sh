#!/bin/sh
# Every rival case, one GPU lock hold per case. Usage: bench/rivals/all.sh [passes] > results.jsonl
cd "$(dirname "$0")/../.."
pass=0
while [ $pass -lt "${1:-1}" ]; do
  pass=$((pass + 1))
  for mode in instanced instanced-static batched separate; do
    for n in 1000 10000 100000; do
      # 100k separate meshes did not finish in 2:41.
      [ "$mode $n" = "separate 100000" ] || tools/gpu node bench/rivals/run.mjs three $mode $n
    done
  done
  for c in "sprites 50000" "sprites 200000" "particles 200000" "particles 1000000"; do
    tools/gpu node bench/rivals/run.mjs pixi $c
  done
done
