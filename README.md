# Personal Site

**一套源码，选择单机或双端，一条命令开始安装。**

## 一键安装

在内容服务器（Debian / Ubuntu）复制运行（首次源码构建需 Docker 数据分区至少 3 GiB 可用空间）：

```bash
bash -euo pipefail -c 'export PATH="$HOME/.local/bin:$PATH"; if ! command -v gh >/dev/null; then SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo; $SUDO apt-get update; $SUDO apt-get install -y gh; fi; gh auth token --hostname github.com >/dev/null 2>&1 || gh auth login --web --git-protocol https </dev/tty; gh api repos/tingelztrust/personal-site/contents/bootstrap.sh --jq .content | base64 -d | bash'
```

- **选 1：单机。** 自动识别本机地址，安装依赖、构建镜像、初始化数据库和后台、发布网站。
- **选 2：双端。** 输入前台（出口）IP、SSH 账号及密码，自动安装前台依赖、配置 Nginx 和受限发布密钥；不需要手工加公钥、改配置或到另一台机器执行命令。已有可用密钥时跳过 SSH 密码；sudo 仍按服务器权限验证。
- 完成后直接显示网站与后台地址。默认账号 `admin@example.com`，默认密码 `admin`；首次登录请修改。

当前仓库私有：新机器首次需按提示完成一次 GitHub 浏览器授权，后续复用。前台账号需为 root 或具有 sudo 权限；若 SSH 与 sudo 密码不同，安装会明确报错，不反复试密码。

默认目录 `~/personal-site`。再次执行同一条命令会拉取更新并升级，保留文章、媒体、账户和配置；源码有本地修改时停止而非覆盖。已下载源码也可直接运行 `./install.sh`。

## 安装后

```bash
cd ~/personal-site
./site status     # 状态
./site logs       # 日志
./site backup     # 私密备份
```

单双端安装包见 [Releases](https://github.com/tingelztrust/personal-site/releases)。高级端口/隔离实例参数见 [安装说明](docs/安装说明.md)，日常使用见 [中文使用手册](docs/使用手册.md)。

本 RC 默认 HTTP + 8080（双端后台 8081），用于内网/Tailscale；双端两机须能互通。不要把默认密码的 HTTP 后台直接开放公网。源码采用 [MIT](LICENSE)，文章、媒体与音乐内容不自动获得 MIT 授权。
