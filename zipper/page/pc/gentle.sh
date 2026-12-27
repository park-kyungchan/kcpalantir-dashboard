#!/bin/bash
# gentle.sh <command...>  (runs on the PC) one browser at a time, on processors 18-21, at the lowest priority.
# The browser's own renderer pins its drawing threads to processors 0-3, past taskset: a watcher moves them back.
exec 9> "$HOME/work/look-kit/lock"; flock 9
( while sleep 1; do for p in $(pgrep -u "$(id -u)" -f 'look-kit/pw/[c]hromium'); do taskset -acp 18-21 "$p"; done; done >/dev/null 2>&1 ) 9>&- &
watch=$!; trap 'kill $watch 2>/dev/null' EXIT
nice -n 19 taskset -c 18-21 "$@" 9>&-
