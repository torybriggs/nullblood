# What a Mac and Linux do in different ways: `. tools/lib/os.sh`. A new tool gets it from here, and `os.mjs` gives it to JavaScript.
# `clang_path` is a clang for WebAssembly, `clang_least` or later, which finds its `wasm-ld`. It prints nothing if there is none.
# `chrome_path` is Google Chrome, or on Linux also Chromium. It prints nothing if there is none.
# `with_lock FILE COMMAND...` waits for the lock of a file, and COMMAND takes the place of this program. `try_lock` does not wait and comes back.
# `low_class COMMAND...` starts a command behind the other programs.
# `memory_free` is a percent, `swap_used` is the swap on the disk in GB, `processor_used SECONDS` is a percent, and `load_now` is the load of the last minute.
# `driver_gb` is all memory of the graphics driver in GB, and `mac_memory` is the part of the line of `memory` that only a Mac has.
# `changed_at FILE` is the time of its last change, and `now_ms` is the time in ms: in one second many jobs can ask, and the number
# of a process says nothing about their order.
# `heat_level` is how hard the system holds the computer back because of heat: 0 is normal, 1 is moderate, 2 is heavy, and 3 and 4 are worse.
# `pmset -g therm` said nothing at level 2 (M3 Max, 2026-12-30). Linux has no simple source for all computers, so it says nothing.
# `lock_path NAME` is the path of a lock or of a folder with slots: `gpu.lock`, `cpu`. Each account of the computer has its own.
# `git config nullblood.locks /tmp/our-` is another start of all names, and `git config nullblood.gpuLock FILE` shares the GPU with another project.
lock_path() {
  [ "$1" != gpu.lock ] || ! setting nullblood.gpuLock || return 0
  echo "$(setting nullblood.locks || echo "/tmp/nullblood-$(id -u)-")$1"
}
# After a `cd` to the root, `$0` can be a path that is not there. Then the current folder has the answer.
setting() { git -C "$(dirname "$0")" config "$1" 2>/dev/null || git config "$1" 2>/dev/null; }
case $(uname -s) in
Darwin*)
  brew=${HOMEBREW_PREFIX:-/opt/homebrew}
  # The clang of Apple cannot build WebAssembly.
  clang_path() { [ ! -x "$brew/opt/llvm/bin/clang" ] || [ ! -x "$brew/opt/lld/bin/wasm-ld" ] || echo "$brew/opt/llvm/bin/clang"; }
  chrome_path() { for one in /Applications "$HOME/Applications"; do one="$one/Google Chrome.app/Contents/MacOS/Google Chrome"; [ ! -x "$one" ] || { echo "$one"; return; }; done; }
  with_lock() { exec lockf -k "$@"; }
  try_lock() { lockf -k -s -t 0 "$@"; }
  low_class() { taskpolicy -c utility "$@"; }
  memory_free() { sysctl -n kern.memorystatus_level 2>/dev/null || echo 100; }
  swap_used() { sysctl -n vm.swapusage | awk '{ print $6 / 1024 }'; }
  driver_gb() { ioreg -r -c IOAccelerator -d 1 2>/dev/null | sed -nE 's/.*"Alloc system memory"=([0-9]+).*/\1/p' | awk '{ s += $1 } END { printf "%.1f", s / 2 ^ 30 }'; }
  mac_memory() { echo "driver=$(driver_gb) compressor=$(vm_stat 2>/dev/null | awk '/page size of/ { page = $8 } /occupied by compressor/ { printf "%.1f", $5 * page / 2 ^ 30 }') "; }
  processor_used() { iostat -n 0 -w "$1" -c 2 | tail -n 1 | awk '{ print 100 - $3 }'; }
  heat_level() { notifyutil -g com.apple.system.thermalpressurelevel 2>/dev/null | awk '$1 == "com.apple.system.thermalpressurelevel" { print $2 }' || true; } # "Failed with code 9" is no level.
  load_now() { sysctl -n vm.loadavg | cut -d' ' -f2; }
  changed_at() { stat -f '%Sm' -t '%m-%d %H:%M' "$1"; }
  now_ms() { perl -MTime::HiRes=time -e 'printf "%d", 1000 * time'; }
  ;;
*)
  # Blood 0.0.30 takes no older one. On ARM the native tests need two versions more, and one clang does both jobs here.
  clang_least() { case $(uname -m) in *aarch64) echo 18 ;; *) echo 16 ;; esac; }
  clang_path() {
    for one in clang clang-23 clang-22 clang-21 clang-20 clang-19 clang-18 clang-17 clang-16; do
      one=$(command -v $one) && [ "$("$one" -dumpversion | cut -d. -f1)" -ge "$(clang_least)" ] && command -v "$("$one" -print-prog-name=wasm-ld)" > /dev/null || continue
      echo "$one"
      return
    done
  }
  chrome_path() { command -v google-chrome || command -v google-chrome-stable || command -v chromium || command -v chromium-browser || true; }
  with_lock() { exec flock -o "$@"; }
  try_lock() { flock -o -n "$@"; }
  low_class() { "$@"; } # `polite` in memory.sh is enough.
  memory_free() { awk '/^MemTotal/ { all = $2 } /^MemAvailable/ { print int(100 * $2 / all) }' /proc/meminfo; }
  # Swap in zram is compressed memory. Linux fills it early, and `MemAvailable` counts what is left, so it is no sign of little memory.
  swap_used() { awk 'NR > 1 && $1 !~ /\/zram[0-9]+$/ { used += $4 } END { print used / 1048576 }' "${SWAPS:-/proc/swaps}" 2>/dev/null; } # SWAPS is a false list for a test.
  driver_gb() { echo 0; }
  mac_memory() { :; }
  processor_used() { { head -n 1 /proc/stat; sleep "$1"; head -n 1 /proc/stat; } | awk '{ all = 0; for (i = 2; i <= 9; i++) all += $i; idle = $5 + $6; if (NR == 1) { a = all; b = idle } else print (all > a ? int(100 - 100 * (idle - b) / (all - a)) : 0) }'; }
  heat_level() { :; }
  load_now() { cut -d' ' -f1 /proc/loadavg; }
  changed_at() { date -r "$1" '+%m-%d %H:%M'; }
  now_ms() { date +%s%3N; }
esac
# mac_only NAME: ends a tool that needs macOS.
mac_only() { case $(uname -s) in Darwin*) ;; *) echo "$1 works only on a Mac." >&2; exit 2 ;; esac; }
