# A lock that all worktrees share needs one version. `. tools/lib/official.sh; official gpu "$@"` gives the work to the copy of `main`.
# `TOOL_SELF=1` uses the own copy: for a test, or for a change of that tool.
official() {
  tool=$1; shift
  [ -z "${TOOL_SELF:-}" ] || return 0
  common=$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 0
  copy="${common%/.git}/tools/$tool"
  [ "$0" -ef "$copy" ] || ! grep -q official.sh "$copy" 2>/dev/null || exec "$copy" "$@"
}
