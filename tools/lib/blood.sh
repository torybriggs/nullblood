# The version of Blood and the build stores of a checkout: `. tools/lib/blood.sh`. `blood.mjs` gives the same to JavaScript.
# `workspace.blood` is the only place that names the version.
# An older Blood cannot read a store that a newer one opened: it stops with exit code 2. So each version has its own stores.
# Blood refuses a store that the group can change, and that is the default for a new folder on Ubuntu.
umask $(printf %03o $((0$(umask) | 022)))
blood_version() { sed -n 's/^ *toolchain: "\([0-9.]*\)".*/\1/p' "$1/workspace.blood"; }
# SHA-1. A Mac has `shasum`, and some kinds of Linux have only `sha1sum`.
sha() { if command -v sha1sum > /dev/null; then sha1sum "$@"; else shasum "$@"; fi; }
stores() { echo "$HOME/.cache/ichor/build/$( (cd "$1" && pwd -P && blood_version .) | sha | cut -c1-12)"; }
