#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if [ "${1:-}" = --help ] && command -v python3 >/dev/null 2>&1; then exec python3 scripts/install.py --help; fi
if [ -d .site ] && [ ! -r .site ]; then exec sudo -E "$0" "$@"; fi
if ! command -v python3 >/dev/null 2>&1 || ! command -v ssh >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
 if [ "$(id -u)" -ne 0 ]; then exec sudo -E "$0" "$@"; fi
 sh scripts/ensure-host.sh
fi
if ! docker info >/dev/null 2>&1; then
 if [ "$(id -u)" -ne 0 ]; then exec sudo -E "$0" "$@"; fi
 sh scripts/ensure-host.sh
fi
exec python3 scripts/install.py "$@"
