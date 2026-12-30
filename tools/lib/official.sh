# A lock that all worktrees share needs one version. `. tools/lib/official.sh; official gpu "$@"` gives the work to the copy of `main`.
# `TOOL_SELF=1` uses the own copy: for a test, or for a change of that tool.
# The main checkout of a worktree, or of a checkout itself: `main_checkout FOLDER`. A bare repository has none.
main_checkout() {
  common=$(git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 1
  [ "${common%/.git}" != "$common" ] || return 1
  printf '%s\n' "${common%/.git}"
}
official() {
  tool=$1; shift
  [ -z "${TOOL_SELF:-}" ] || return 0
  copy=$(main_checkout "$(dirname "$0")") || return 0
  copy=$copy/tools/$tool
  [ "$0" -ef "$copy" ] || ! grep -q official.sh "$copy" 2>/dev/null || exec "$copy" "$@"
}
