# The first lines of a shell tool are its help text: `. tools/lib/help.sh` answers --help with them.
case "${1:-}" in -h | --help) sed -n '2,/^[^#]/s/^# \{0,1\}//p' "$0"; exit 0 ;; esac
