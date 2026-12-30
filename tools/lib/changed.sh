# `changed_here FOLDER`: true if this checkout has its own changes in FOLDER, in commits or not. A change that came from the engine does not count.
# The start is the last common commit with the engine: `engine` in a repository of a game, `origin` in a plain clone, and else the local `main`.
changed_here() {
  for start in engine/main origin/main main; do
    git rev-parse -q --verify "$start" > /dev/null || continue
    git diff --quiet --merge-base "$start" -- "$1" && return 1
    return 0
  done
  return 1
}
