# `. tools/lib/swap.sh`, then `swap NEW OLD`: the new file or folder takes the place of the old one in one step, so no read fails.
# macOS has `renameatx_np` and RENAME_SWAP for it, and Linux has `renameat2` and RENAME_EXCHANGE: a number of a system call, the number of this folder, and 2.
case $(uname -sm) in Darwin*) exchange='488, -2' ;; *aarch64) exchange='276, -100' ;; *) exchange='316, -100' ;; esac
swap() {
  if [ -e "$2" ] && perl -e 'my ($call, $here) = split ",", shift; exit(syscall($call + 0, $here + 0, $ARGV[0], $here + 0, $ARGV[1], 2) != 0)' "$exchange" "$1" "$2" 2>/dev/null; then
    rm -rf "$1"
  else
    rm -rf "$2" &&
    mv "$1" "$2"
  fi
}
