#!/usr/bin/env bash
set -Eeuo pipefail
if [[ ${1:-} == --help ]]; then
 printf '%s
' 'GitHub 一键安装：自动拉取源码，选择单机/双端并完成安装。' '可选：PERSONAL_SITE_HOME=安装目录 PERSONAL_SITE_REF=分支或tag；其他参数转交 install.sh。'
 exit 0
fi
export PATH="$HOME/.local/bin:$PATH"
repo=${PERSONAL_SITE_REPO:-tingelztrust/personal-site}
ref=${PERSONAL_SITE_REF:-main}
dest=${PERSONAL_SITE_HOME:-$HOME/personal-site}
[[ $repo =~ ^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$ && $ref != -* ]] || { echo '仓库或分支无效'; exit 1; }
missing=()
for program in git gh; do command -v "$program" >/dev/null || missing+=("$program"); done
if (( ${#missing[@]} )); then
 sudo_cmd=(); [[ $(id -u) == 0 ]] || sudo_cmd=(sudo)
 "${sudo_cmd[@]}" apt-get update
 "${sudo_cmd[@]}" apt-get install -y "${missing[@]}"
fi
if ! gh auth token --hostname github.com >/dev/null 2>&1; then
 echo '当前是私有仓库：新机器首次需要 GitHub 浏览器授权；已有登录会复用。'
 gh auth login --hostname github.com --web --git-protocol https </dev/tty
fi
gh api user --jq .login >/dev/null || { echo 'GitHub 连通性/权限检查失败；已有凭据未删除，不重复申请授权'; exit 1; }
helper='!gh auth git-credential'
url="https://github.com/$repo.git"
git_auth=(-c credential.https://github.com.helper= -c "credential.https://github.com.helper=$helper")
if [[ -e $dest ]]; then
 [[ -d $dest/.git ]] || { echo "拒绝覆盖已有非源码目录：$dest"; exit 1; }
 current=$(git -C "$dest" remote get-url origin)
 [[ $current == "$url" || $current == "https://github.com/$repo" ]] || { echo '已有目录不是目标仓库，停止以保护数据'; exit 1; }
 git -C "$dest" diff --quiet && git -C "$dest" diff --cached --quiet || { echo '源码有本地修改，停止以免覆盖；.site 数据不受影响'; exit 1; }
 git "${git_auth[@]}" -C "$dest" fetch origin "$ref"
 git -C "$dest" merge --ff-only FETCH_HEAD
else
 git "${git_auth[@]}" clone --branch "$ref" --single-branch "$url" "$dest"
fi
git -C "$dest" config --local --replace-all credential.https://github.com.helper ''
git -C "$dest" config --local --add credential.https://github.com.helper "$helper"
printf '源码已就绪：%s
' "$dest"
cd "$dest"
if [[ ! -t 0 ]] && { : </dev/tty; } 2>/dev/null; then exec bash ./install.sh "$@" </dev/tty; fi
exec bash ./install.sh "$@"
