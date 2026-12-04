# Personal Site

欢迎访问我的个人网站：[«redacted:secret-source».com](https://«redacted:secret-source».com/)。

自托管的个人网站。Astro 前台，Payload 3 中文后台，PostgreSQL 存内容。在后台点发布，程序生成静态页面并切换上线；留言、音乐、荐歌这类需要当场处理的请求走动态接口。源码 MIT，仓库目前私有。

## 目录

- [功能](#功能)
- [环境要求](#环境要求)
- [第一次安装](#第一次安装)
- [安装后](#安装后)
- [发布是怎么工作的](#发布是怎么工作的)
- [双端部署](#双端部署)
- [域名和 HTTPS](#域名和-https)
- [界面](#界面)
- [日常维护](#日常维护)
- [已知限制](#已知限制)
- [开发](#开发)
- [联系](#联系)

## 功能

| 模块 | 后台能做什么 | 前台表现 |
| --- | --- | --- |
| 文章 | 富文本正文，封面，摘要，分类，标签，文章系列，相关文章（最多 6 篇），SEO 标题和描述，文档导入 | `/posts`，按分类、标签、精选、最近分列表；可设发布时间，到时间才公开 |
| 动态 | 一段文字加多张图，标签，置顶 | `/moments`，首页可显示最近几条 |
| 独立页面 | 单独的内容页 | `/pages/<标识>`，可挂进导航 |
| 音乐 | 上传音频或填外链，歌名、歌手、专辑、歌词、歌单名、排序 | `/music`，跨页播放器，默认单曲循环 |
| 留言 | 访客提交，人工审核后公开，可置顶、加入精选 | `/guestbook`，显示昵称、内容、地区、时间；完整 IP 只在后台可见 |
| 荐歌 | 访客填 1–300 字，每个访客每分钟一次 | 只进后台「访客荐歌」，不公开 |
| 站点设置 | 站名、页眉、介绍、头像、图标、导航（最多 12 个直接入口）、页脚链接、悬浮栏模块和顺序、功能开关 | 浅色/深色主题，站内搜索，RSS（`/rss.xml`），sitemap |
| 阅读 | 首页标题、问候语、简介、封面图、各模块数量和顺序 | 正文字号 14–26 px，按浏览器记忆 |

「访客 IP 与地理问候」开关打开时，会把访客 IP 发给 ip-api.com 和 ipapi.co 查地区。不需要就在「网站设置 → 功能与隐私」关掉。

## 环境要求

| 项目 | 要求 |
| --- | --- |
| 系统 | Debian 或 Ubuntu。缺 Docker 时安装器自动安装，只认这两个发行版 |
| 账号 | root，或能用 `sudo` 的账号 |
| 软件 | `python3`、`ssh`、Docker Engine 和 Compose 插件（缺了会装） |
| 磁盘 | Docker 数据目录至少 10 GiB 可用；源码构建时低于 3 GiB 会中止 |
| 网络 | 构建时访问 Docker Hub、npm、Debian 软件源；公网模式还要出站访问 Let's Encrypt 和域名商 API |
| 不需要 | Node.js、自己建数据库、在服务器登录 GitHub |

## 第一次安装

单机：网站、后台、数据库在同一台机器。第一次装选这个。

1. 下载 [`personal-site-0.1.0-rc.6.zip`](https://github.com/tingelztrust/personal-site/releases/tag/v0.1.0-rc.6)，解压。下载需要有权访问本仓库的 GitHub 账号。远程服务器用 SFTP 把整个文件夹传到账号主目录，步骤见[安装说明](docs/安装说明.md#把安装包放到服务器)。
2. 进入能看到 `install.sh` 的目录，运行：

   ```bash
   bash install.sh
   ```

3. 按提示填写：

   | 顺序 | 提示 | 填什么 |
   | --- | --- | --- |
   | 1 | 安装方式 | `1` 单机 |
   | 2 | 访问地址 | `1` 只在局域网用；`2` 用域名公开 |
   | 3 | 监听 IPv4、端口（局域网） | 服务器自己的局域网 IP，默认端口 `8080` |
   | 3 | 域名、公网 IPv4、解析方式（公网） | 见[域名和 HTTPS](#域名和-https) |
   | 4 | 管理员邮箱 | 默认 `admin@example.com`，只作登录名 |
   | 5 | 确认 | `y` 开始；直接回车取消，不写任何文件 |

   首次安装要下载镜像并构建。结束后安装器自己访问一遍首页、公开接口和后台登录页，都通了才显示「安装完成」。

## 安装后

| 项目 | 位置 |
| --- | --- |
| 网站 | 局域网 `http://<服务器 IP>:8080`；公网 `https://<域名>` |
| 后台 | 网站地址后加 `/admin` |
| 初始密码 | 同一目录运行 `python3 site login`。密码随机生成，只存在 `.site/access.txt` |
| 运行数据 | `.site/`：配置、密钥、数据库、媒体、发布产物。不要提交到 Git，不要打包给人 |
| 容器 | Compose 项目 `personal-site`：`postgres`、`cms`、`publisher`、`runtime`、`nginx`，公网模式多一个 `tls` |

后台所有账号都是管理员，没有访客注册。第一次登录后在「管理员账号」里改邮箱和密码。

## 发布是怎么工作的

`publisher` 每 30 秒比对一次内容指纹，有变化就调用 Astro 构建，把生成的页面整体切换到新目录。构建失败时旧版本继续在线；工作台「网站发布」显示最近一次成功和失败原因，可以重试或回退上一个静态版本。回退不动数据库。

留言、荐歌、音乐播放、访客地区这些请求由 `runtime` 处理，它从 `cms` 读数据。文章页是生成好的 HTML，不查数据库。

## 双端部署

两台机器。内容机跑后台、数据库和构建；前台机只放生成好的页面和动态接口的代理，不提供 `/admin`。

| | 内容机 | 前台机 |
| --- | --- | --- |
| 容器 | `postgres`、`cms`、`publisher`、`runtime`、`nginx` | `nginx`，公网模式加 `tls` |
| 监听 | 后台 `8081`，动态接口 `4322`，都只在私网 | 局域网 `8080`；公网 `80` 和 `443` |
| 公网域名指向 | 否 | 是 |
| 宕机后果 | 前台已有文章仍可读，留言、音乐、未缓存的图片不可用 | 整站打不开 |

前置条件：两台机器私网互通（同一局域网、云内网、WireGuard、Tailscale 都可以，安装器不代配）；内容机能 SSH 登录前台；前台账号能 `sudo`。

只在内容机运行 `bash install.sh`，安装方式选 `2`。填前台机的私网 IP 和 SSH 用户名；有密钥用密钥，没有会提示输 SSH 密码。局域网模式再填前台端口；公网模式填域名和前台机的公网 IPv4。后台地址是内容机的 `http://<内容机私网 IP>:8081/admin`。

## 域名和 HTTPS

公网模式用 Caddy 申请 Let's Encrypt 证书并自动续签，HTTP 自动跳转 HTTPS。前提三个：域名有一条 A 记录指向服务器公网 IPv4；服务器 `80`、`443` 能从外网访问（云安全组和系统防火墙自己放行）；中国大陆服务器按云平台要求完成备案。

安装向导第 3 步选解析方式：

| 域名在哪解析 | 选项 | 要填的凭据 | 凭据需要的权限 |
| --- | --- | --- | --- |
| 任何平台 | `1` 自己加 | 无。去域名商「解析」页加 A 记录：主机记录 `blog`，值填公网 IPv4 | 用 `example.com` 本身时主机记录填 `@` 或留空 |
| 阿里云云解析 | `2` | AccessKey ID、AccessKey Secret | 该域名的 `alidns:DescribeDomainRecords`、`alidns:AddDomainRecord` |
| 华为云云解析 | `3` | Access Key ID、Secret Access Key；账户要求项目范围时再填项目 ID | `dns:zone:list`、`dns:recordset:list`、`dns:recordset:create` |
| 华为云，已有临时凭据 | `5` | IAM Token | 同上 |
| 腾讯云 DNSPod | `6` | SecretId、SecretKey | 该域名的 `dnspod:DescribeRecordList`、`dnspod:CreateRecord`，或预设策略 `QcloudDNSPodFullAccess` |
| Cloudflare | `4` | API Token | Zone → Read，DNS → Edit，范围限定该域名；记录必须是「仅 DNS」，橙色云朵会导致证书申请失败 |

用凭据时向导先查记录：已有相同的 A 记录就跳过；已有指向其他 IP 的 A、AAAA、CNAME 或暂停记录会停下，不覆盖。凭据只在终端输入一次，不写入磁盘。

操作位置和打不开时的排查见[域名和 HTTPS](docs/域名和HTTPS.md)。

## 界面

![首页](docs/images/home-light.png)

<details>
<summary>文章页和深色模式</summary>

| 文章页 | 深色首页 |
| --- | --- |
| ![文章页](docs/images/reading.png) | ![深色首页](docs/images/home-dark.png) |

</details>

截图内容是演示数据，新装的站没有文章。作者自己在用的站点是 [tingelztrust.com](https://tingelztrust.com/)，含未开源的定制。

## 日常维护

在安装目录执行：

| 命令 | 作用 |
| --- | --- |
| `python3 site status` | 容器状态和最近一次发布结果 |
| `python3 site logs [服务名]` | 默认看 `cms` 和 `publisher`；公网证书问题看 `python3 site logs tls` |
| `python3 site stop` / `python3 site start` | 停止、启动 |
| `python3 site backup` | 备份数据库、媒体和配置到上级目录的 `site-backup-<时间>.tar.gz`，权限 0600。备份期间后台暂停写入 |
| `python3 site restore <备份> --to <新目录> --url <地址> --port <端口>` | 恢复到一个新目录，只支持单机，不覆盖现有站点 |

升级：先备份，用新版文件覆盖旧源码但保留 `.site/`，再运行 `bash install.sh --rebuild`。账号、内容和设置不变。

写作、审核留言、加音乐的步骤见[使用手册](docs/使用手册.md)；报错先看[维护与排错](docs/维护与排错.md)。

## 已知限制

- 局域网模式只有 HTTP。HTTPS 只在公网域名模式下提供。
- 一个安装对应一个域名，不含 `www` 跳转和泛域名证书。
- 重跑安装沿用原设置，不能用它把单机改成双端、更换域名或迁移地址。
- 备份只能恢复成单机实例。
- 媒体文件默认私密，文章公开不会自动公开其中的图片；素材改回私密也收不回已被下载的副本。
- 公网模式的真实证书签发、各域名商的真实账号写入尚未实地验收，范围见[验收记录](docs/验收记录.md)。

## 开发

| 目录 | 内容 |
| --- | --- |
| `apps/web` | Astro 7 前台 |
| `apps/cms` | Payload 3.89 + Next.js 16 后台，含数据库迁移 |
| `services/runtime` | 公开动态接口（Node） |
| `services/publisher` | 构建与发布（Python） |
| `scripts` | 安装向导、DNS、备份、恢复 |
| `tests` | Node 和 Python 回归 |

镜像基于 `node:22.23.4-bookworm-slim`，依赖 `postgres:17.6-alpine`、`nginx:1.28.0-alpine`、`caddy:2.11.2-alpine`，版本都写死在 `Dockerfile` 和 `scripts/deployment.py`。

```bash
npm ci
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

其他文档：[安全说明](docs/安全说明.md) · [发布流程](docs/发布说明.md)

## 联系

有其他需求（想加的功能、部署方式、文档），或者安装时卡住了，可以在仓库提 Issue，或者用[我的个人网站](https://«redacted:secret-source».com/)上的邮箱联系我。
