# Personal Site · Astro + Payload + Nginx

**状态：0.1.0-rc.2 私网验收版；尚未上传 GitHub。**

一套源码，两种部署。日常写作、动态、音乐、留言审核、首页与菜单都在中文 Payload 后台完成。

## 默认网站

- 首页、文章 → 最近文章 / 精选文章、动态 → 音乐、留言。
- 不附带任何作者文章、照片、音乐、分类、私有 Git 历史或生产凭据。
- 不包含项目、功能、我的、设备展示、相册，以及尺规和钢笔火箭装饰。
- 保留 IP 问候、跟随悬浮栏、搜索、主题切换、移动端与跨页持续播放器。
- 分类、标签与独立页面默认留空，之后在后台添加；菜单选择对应内容即可生成链接。

## 两种部署

| 方案 | 内容端 | 前台端 |
|---|---|---|
| 单机整合 | 同一服务器运行 Payload、PostgreSQL、Astro 构建发布器、动态 API、Nginx | 同机 Nginx 提供静态网站与同源接口 |
| 双端隔离 | Payload、PostgreSQL、Astro 构建发布器、动态 API、后台认证代理 | 另一服务器只常驻 Nginx 和静态发布物，不安装 Node/Payload/数据库 |

双端公开端不转发 `/admin`、Payload 通用 API 或管理员凭据。媒体、留言、音乐和 IP 识别通过白名单动态接口连接内容端；内容端断线时静态文章仍可访问，动态功能可能不可用。

## 开始安装

在内容服务器获取干净源码并进入目录，运行：

```sh
./install.sh
```

按提示选择部署方案、网站地址和管理员邮箱。双端再提供前台服务器 SSH 地址；OpenSSH 如有需要会交互提示密码。安装器生成数据库口令、内部接口密钥、管理员初始密码与受限发布密钥，不需要手改 `.env`、Nginx 或数据库。

初始登录资料仅保存在本次安装目录 `.site/access.txt`，请在服务器上查看，登录后立即修改初始密码。`.site/` 是私密运行数据，不能提交 Git 或作为公开源码包。

**本 RC 安装器只接受 HTTP 地址，供 Tailscale / 内网验证。不要直接暴露公网 HTTP 管理后台。域名 HTTPS 与证书自动续签尚未交付，不能把本版描述为公网生产即装即用。** 本限制不影响两种架构的私网安装验证。Docker 不存在时可在 Debian/Ubuntu 通过官方软件源安装；已有 Docker 的数据不会清理或迁移。

非交互示例（替换示例地址）：

```sh
./install.sh --mode single --url http://100.100.100.10:8080 --bind 100.100.100.10 --project site-single --email admin@example.com
./install.sh --mode split --url http://100.100.100.20:8080 --edge root@100.100.100.20 --bind 100.100.100.10 --admin-host 100.100.100.10 --bridge-host 100.100.100.10 --edge-bind 100.100.100.20 --port 8081 --project site-split --email admin@example.com
```

双端两台服务器需要通过私网互通，并已有 Docker + Compose；当前前台安装器不自动更改防火墙、不部署 VPN、不改已有 Nginx/容器。端口有冲突时先报告失败，不接管已有业务。通过 SSH 部署不代表提供公网可达性。

## 后台日常操作

见 [中文使用手册](docs/使用手册.md)。保存成功不等于前台已更新：回到工作台查看发布状态，通常约半分钟开始构建；构建失败保留旧站，可重新发布或回退静态版本。

## 运行与备份

```sh
./site status
./site logs
./site stop
./site start
./site backup
```

备份包含逻辑数据库、媒体和私密配置，文件权限 0600；请像密码一样保管。备份时短暂暂停可写服务，静态网页保留。恢复仅允许另一个未安装的源码目录，拒绝覆盖当前实例：

```sh
./site restore /绝对路径/备份.tar.gz --to /另一个干净源码目录 --url http://127.0.0.1:8082 --bind 127.0.0.1 --port 8082 --project site-restored
```

当前恢复器把任一方案的备份恢复为独立单机实例，不会自动重新配对原双端前台。恢复流程必须进一步核对实际文章、音乐 Range、媒体和留言，不以容器启动代替恢复完成。静态回退不恢复数据库，数据库内容修改请使用备份恢复。

## 开发与测试

版本由 `package-lock.json` 锁定，安装不要求宿主机安装 Node。Docker 镜像构建运行严格 TypeScript 检查和 Next.js 生产构建。

```sh
npm test
PAYLOAD_SECRET=local-regression-fixture-not-for-production node --import=tsx/esm tests/payload-csrf.integration.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

实测结果与未覆盖范围见 [验收记录](docs/验收记录.md)。

`tests/e2e.py` 在真实安装上创建明确标记的验收数据，验证草稿/发布、分类和独立页面菜单、音频私密/公开与 Range、人工留言审核及 IP 识别，再用 `cleanup` 删除全部跟踪记录。不要对私人生产站运行验收脚本。

目录：`apps/web` 前台；`apps/cms` 后台；`packages/contracts` 共享契约；`services/runtime` 公开动态接口；`services/publisher` 构建与受限发布；`scripts` 安装/备份/恢复；`tests` 验收。

## 隐私与边界

见 [安全说明](docs/安全说明.md)。本项目不能阻止站长主动公开私人素材，也不提供任意新增业务模块的无代码生成器。音乐版权由上传者负责，测试音频由脚本生成，不附带商业歌曲。

### 内网后台登录修复

后台通过认证代理兼容普通 HTTP 浏览器缺少 Fetch Metadata 的情况，仅为缺失 Origin 的 GET/HEAD 请求补同源来源；显式跨站来源和非安全方法仍保持原来的拒绝规则。两套后台按各自后台 URL 使用独立 Cookie 名称，避免同 IP 不同端口互相覆盖登录态。双端内容机现在也运行自动配置的后台 Nginx，公开端仍只运行其原有 Nginx，不开放后台。

已安装实例更新源码和镜像后重新执行 `./install.sh`，安装器自动补齐/更新后台代理配置；不清数据库，不重置密码。

## 开源版默认管理员

新安装默认账号 `admin@example.com`，默认密码 `admin`。这是公开的演示初始凭据，首次登录后应在后台「账户」修改邮箱和密码，再向其他人开放管理端。安装时可用 `--email` 更换邮箱，使用 `--prompt-password` 安全交互设置密码（不放命令行参数）。普通重装和升级不会重置已有账户。

- 主导航为首页、文章、动态、留言，无下拉。音乐从侧栏、播放器或音乐页面访问。
- 每页页脚有 MIT 开源协议入口；后台「开源协议」可编辑内容授权说明，第三方音乐等不自动受 MIT 授权。
- 留言通过审核后可「置顶」或「加入精选区」，撤销审核即不公开；音乐默认单曲循环；文章字号可调并在本浏览器保留。

### 数据库升级

安装器自动执行版本化数据库迁移。老版数据库仅在完整匹配基线字段后登记旧结构，随后只增添本版表和字段；不会通过 development schema push 修改已有库，也不会删除内容。请先 `./site backup` 再升级；不要并行运行两个安装器。

双端已有安装升级时也会自动同步 edge 的受限发布接收器与 Nginx 路由，执行配置检查和 reload；不需要手工补荐歌接口。
