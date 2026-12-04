#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' '先在 Debian / Ubuntu 安装 Python：sudo apt install python3' '装好后，回来运行 bash install.sh。' >&2
    exit 1
fi
case "${1:-}" in -h|--help) exec python3 scripts/install.py "$@" ;; esac
if [ "$(id -u)" != 0 ] &&
   { { [ -d .site ] && [ ! -x .site ]; } || ! command -v ssh >/dev/null 2>&1 ||
      ! docker compose version >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; }; then
    if ! command -v sudo >/dev/null 2>&1; then
        printf '%s\n' '需要可执行 sudo 的服务器账号，或让服务器管理员运行安装器。' >&2
        exit 1
    fi
    printf '%s\n' '安装涉及 Docker，需要服务器管理员权限。若 sudo 提示密码，请输入你登录这台服务器用的密码。'
    exec sudo --preserve-env=SSH_CONNECTION,SSH_AUTH_SOCK sh "$PWD/install.sh" "$@"
fi
exec python3 scripts/install.py "$@"
