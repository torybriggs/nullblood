#!/bin/sh
# Install the packages of the tools in node_modules, if they are absent: tools/lib/packages.sh
# Some builds can ask at the same time. One of them installs, and the others wait. npm writes `.package-lock.json` last.
set -eu
cd "$(dirname "$0")/../.."
[ ! -e node_modules/.package-lock.json ] || exit 0
[ -n "${PACKAGES_LOCKED:-}" ] || { . tools/lib/os.sh; export PACKAGES_LOCKED=1; with_lock "$(lock_path packages.lock)" tools/lib/packages.sh; }
npm ci --silent --no-audit --no-fund
