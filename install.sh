#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if ! command -v python3 >/dev/null 2>&1; then
  if [ "$(id -u)" -ne 0 ]; then sudo apt-get update && sudo apt-get install -y python3; else apt-get update && apt-get install -y python3; fi
fi
if ! docker compose version >/dev/null 2>&1; then
  printf '%s\n' '需要 Docker Engine 和 Compose。安装器仅自动处理 Debian/Ubuntu，不删除或迁移已有 Docker 数据。'
  if [ "$(id -u)" -ne 0 ]; then exec sudo -E "$0" "$@"; fi
  . /etc/os-release
  case "$ID" in debian|ubuntu) ;; *) printf '%s\n' '此系统请先安装 Docker 与 Compose。'; exit 1;; esac
  apt-get update
  apt-get install -y ca-certificates curl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/%s %s stable\n' "$(dpkg --print-architecture)" "$ID" "${VERSION_CODENAME}" > /etc/apt/sources.list.d/personal-site-docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
if ! docker info >/dev/null 2>&1; then exec sudo -E "$0" "$@"; fi
exec python3 scripts/install.py "$@"
