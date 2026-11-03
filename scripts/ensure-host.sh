#!/bin/sh
set -eu
if [ "$(id -u)" -ne 0 ]; then exec sudo sh "$0" "$@"; fi
if ! command -v python3 >/dev/null 2>&1 || ! command -v ssh >/dev/null 2>&1; then apt-get update; apt-get install -y python3 openssh-client; fi
if ! docker compose version >/dev/null 2>&1; then
 . /etc/os-release
 case "$ID" in debian|ubuntu) ;; *) echo '自动安装依赖支持 Debian/Ubuntu'; exit 1;; esac
 apt-get update; apt-get install -y ca-certificates curl
 install -m 0755 -d /etc/apt/keyrings
 curl --proto '=https' -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
 chmod a+r /etc/apt/keyrings/docker.asc
 printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/%s %s stable
' "$(dpkg --print-architecture)" "$ID" "$VERSION_CODENAME" > /etc/apt/sources.list.d/personal-site-docker.list
 apt-get update; apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then systemctl start docker; fi
docker info >/dev/null
