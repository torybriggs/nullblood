#!/bin/sh
# The memory of this computer, one line in GB: `. tools/lib/os.sh; . tools/lib/memory.sh; memory`, or `sh tools/lib/memory.sh`.
# `disk` is the free disk. `driver` is all memory of the graphics driver. `footprint` and the Activity Monitor do not show the canvases and buffers in it.
disk_gb() { df -Pk "$HOME" 2>/dev/null | awk 'NR == 2 { printf "%d", $4 / 1048576 }'; }
free_disk() { echo "${DISK_FREE:-$(disk_gb)}"; }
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
# May a new heavy job start? No on a hot computer, and no on a full disk. The jobs that run go on. `git config nullblood.freeDisk 40` is another limit
# for the disk, in GB. It says the reason one time. Heat ends by itself, so the caller waits. A full disk does not: after DISK_WAIT seconds the job stops.
# MAC_HEAT is a file with the level in place of that of the system, and DISK_FREE is a false number, for a test.
heat() {
  level=$(if [ -n "${MAC_HEAT:-}" ]; then cat "$MAC_HEAT"; else heat_level; fi 2>/dev/null || true)
  case $level in '' | *[!0-9]*) echo 0 ;; *) echo "$level" ;; esac
}
# Hot from level 2 until 10 s after it (HEAT_WAIT). The file has the time of the last look at that level, for all jobs together.
HEAT=${ICHOR_HEAT:-$(lock_path heat)}
hot() {
  now=$(date +%s)
  if [ "$(heat)" -ge 2 ]; then echo "$now" 2>/dev/null > "$HEAT" || true; return 0; fi
  { read -r last < "$HEAT"; } 2>/dev/null || last=0
  [ $((now - ${last:-0})) -lt "${HEAT_WAIT:-10}" ]
}
cool() {
  hot || return 0
  [ -n "${said_hot:-}" ] || echo 'The computer is hot, so no new heavy job starts. This one waits until it is cooler. `tools/cpu --list` and `tools/gpu --list` show the jobs that run.' >&2
  said_hot=1
  return 1
}
# answer AGE QUESTION: asks `cool` or `may_start`. A look costs 40 ms, so an answer holds for 2 s, and a yes holds for AGE seconds.
looked=0 good=
answer() {
  age=$(($(date +%s) - looked))
  if [ $age -lt 2 ] || { [ -n "$good" ] && [ $age -lt "$1" ]; }; then [ -n "$good" ]; return; fi
  looked=$(date +%s) good=
  ! "$2" || good=1
  [ -n "$good" ]
}
disk_limit() { limit=$(setting nullblood.freeDisk || true); case $limit in '' | *[!0-9]*) echo 5 ;; *) echo "$limit" ;; esac; }
may_start() {
  left=$(free_disk) limit=$(disk_limit)
  if [ "${left:-$limit}" -lt "$limit" ]; then # No answer from the system is no reason to stop.
    if [ -z "${full_since:-}" ]; then
      full_since=$(date +%s)
      echo "The disk has $left GB free, and a heavy job needs $limit GB. Make space with \`tools/clean\`, or set another limit: \`git config nullblood.freeDisk 5\`. This job stops in ${DISK_WAIT:-10} s." >&2
    fi
    [ $(($(date +%s) - full_since)) -lt "${DISK_WAIT:-10}" ] || { echo "STOP: the disk still has only $left GB free." >&2; exit 1; }
    return 1
  fi
  full_since=
  cool
}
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
