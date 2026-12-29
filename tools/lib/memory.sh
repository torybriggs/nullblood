#!/bin/sh
# The memory of this computer, one line in GB: `. tools/lib/os.sh; . tools/lib/memory.sh; memory`, or `sh tools/lib/memory.sh`.
# `disk` is the free disk. `driver` is all memory of the graphics driver. `footprint` and the Activity Monitor do not show the canvases and buffers in it.
disk_gb() { df -k "$HOME" | awk 'NR == 2 { printf "%.0f", $4 / 1048576 }'; }
memory() {
  echo "$(mac_memory)swap=$(swap_used | awk '{ printf "%.1f", $1 }') free=$(memory_free)% disk=$(disk_gb)GB"
}
# After a test that leaves WebGPU memory in another program, this number grows from hour to hour.
DRIVER_LIMIT=${DRIVER_LIMIT:-20}
driver_warning() {
  held=$(driver_gb)
  if awk "BEGIN { exit !($held > $DRIVER_LIMIT) }"; then
    echo "WARNING: the graphics driver holds $held GB, more than $DRIVER_LIMIT GB. See \"the memory of the Mac\" in skills/nullblood/references/test-and-debug.md." >&2
  fi
}
# A person uses this Mac, so our jobs give way to all other programs: `polite 10`, and `polite 5` for a proof, which goes before the rest.
# All that the job starts has the same number. A job in a polite job keeps the number that it has.
polite() { [ "$(ps -o nice= -p $$)" -gt 0 ] || renice "$1" -p $$ > /dev/null 2>&1 || true; }
# How many heavy jobs and how many browsers may run now. Little free memory or much swap makes both fewer.
# A full processor makes only the jobs fewer: people wait for a capture, and it needs little of the processor.
# The load of macOS is not the measure. It also counts the threads that stand on the slow cores: at a load of 35, more than half of the
# processor was free.
# While the proof of a merge runs, two run: a proof starts five jobs of its own.
# MAC_FREE, MAC_SWAP and MAC_BUSY are false numbers for a test.
free_memory() { echo "${MAC_FREE:-$(memory_free)}"; }
tight() { echo "$(free_memory) ${MAC_SWAP:-$(swap_used)}" | awk '{ exit !($1 < 40 || $2 > 4) }'; }
browsers() { if tight; then echo 1; else echo 3; fi; }
jobs_now() { if tight || proof || full "$1"; then echo 2; else echo 3; fi; }
# A quiet window is for measurements: `tools/gpu --quiet`. In it no processor job starts, and no proof. A proof that runs goes to its end first.
# After a window there is none for 5 minutes, so that merges and builds continue. The file of a window or of a proof has its end and its owner, and it counts only while both hold.
QUIET=${ICHOR_QUIET:-$(lock_path quiet)} PROOF=${ICHOR_PROOF:-$(lock_path proof)}
before_end() { { read -r ends owner < "$1"; } 2>/dev/null && [ "$(date +%s)" -lt "$ends" ]; }
quiet() { before_end "$QUIET" && kill -0 "$owner" 2>/dev/null; }
proof() { before_end "$PROOF" && kill -0 "$owner" 2>/dev/null; }
# Is there time for a full measurement? A proof starts at the end of a window, and a measurement beside a proof is not valid.
room() { before_end "$QUIET" && [ $((ends - $(date +%s))) -ge "${QUIET_NEED:-75}" ]; }
hold() { echo "$2 $3" > "$1.$$" && mv "$1.$$" "$1"; }
# Waits for a window, and comes back when no proof runs. A measurement beside a proof is not valid, so there is no other way.
ask_quiet() {
  said=
  until { quiet && room; } || [ "$(date +%s)" -ge $(($(cut -d' ' -f1 "$QUIET" 2>/dev/null || echo 0) + 300)) ]; do
    [ -n "$said" ] || { said=1; echo 'Waits for the next quiet window, for 5 minutes or less.' >&2; }
    sleep 1
  done
  while proof; do hold "$QUIET" $(($(date +%s) + 180)) $$; sleep 1; done
  { quiet && room; } || hold "$QUIET" $(($(date +%s) + 180)) $$
}
# Waits until less than 30 % of the processor is in use, or for 90 s (`QUIET_WAIT` looks of 2 s).
calm() { n=0; while [ $n -lt "${QUIET_WAIT:-45}" ] && [ "$(processor_used 2)" -ge 30 ]; do n=$((n + 1)); done; }
# Is the processor full? Yes above 85 %, and no again below 75 %, so that the answer does not change all the time.
# File $1 has the last answer, for all jobs together. A look takes 5 s, so it runs beside the caller, not more than one in 10 s.
full() {
  if [ -n "${MAC_BUSY:-}" ]; then look "$1"
  elif asked=$(cat "$1.asked" 2>/dev/null || true); [ $(( $(date +%s) - ${asked:-0} )) -ge 10 ]; then
    date +%s > "$1.asked.$$" && mv "$1.asked.$$" "$1.asked" # In one step: another job never reads an empty file.
    look "$1" > /dev/null 2>&1 &
  fi
  { read -r at part answer < "$1"; } 2>/dev/null || return 0
  [ "$answer" = full ] || [ $(( $(date +%s) - ${at:-0} )) -gt 60 ]
}
look() {
  part=${MAC_BUSY:-$(processor_used 5)}
  answer=$(awk '{ print $3 }' "$1" 2>/dev/null || true)
  if [ "$part" -gt 85 ]; then answer=full; elif [ "$part" -lt 75 ]; then answer=free; fi
  echo "$(date +%s) $part ${answer:-free}" > "$1.$$" && mv "$1.$$" "$1"
}
[ "${0##*/}" != memory.sh ] || { . "$(dirname "$0")/os.sh"; memory; }
