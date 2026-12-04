# 把网站绑到自己的域名

只想在同一个局域网内打开网站，可以完整跳过这页。域名、DNS 和证书是三回事：域名是地址，DNS 把这个地址指到你的服务器，证书让浏览器和服务器之间走加密的 `https://`。

## 先准备什么

- **域名**：例如你买了 `example.com`，想用 `blog.example.com` 做博客。已经有网站或邮箱在用主域名时，建议给这个站用一个没用过的子域名。向导只为你填写的一个域名配置，不会把 `www` 和主域名都开通。
- **公网 IPv4**：云服务器控制台一般在实例详情里写「公网 IP」或「弹性公网 IP」。单机填这台服务器的公网 IP；双端填**前台机**的公网 IP。
- **端口**：云控制台的「安全组」和系统防火墙要允许外面连进 TCP `80`、`443`，且不能已有其他服务占用。家用网络如果没有独立公网地址，光改 DNS 不会让外面连进来；不要尝试把后台的 HTTP 端口映射公网。中国大陆的服务器请先按云平台要求办理备案。[阿里云前置要求](https://help.aliyun.com/zh/dns/pubz-add-website-parsing) · [华为云前置要求](https://support.huaweicloud.com/usermanual-dns/dns_usermanual_06012.html)

运行 `bash install.sh`，先选单机或双端，再选「用域名公开」。网站域名只填 `blog.example.com` 这样的名字，不加 `https://`；公网 IP 填服务器的实际值。下面两种解析办法任选一种。

## 方法一：去域名商页面加一条记录（推荐）

1. 在向导选「我自己加 / 已添加」。
2. 打开**实际负责解析域名的平台**。在阿里云或华为云买的域名，如果没有改过 DNS 服务器，一般就在原来的后台添加。不需要开通 Cloudflare、CDN 或买证书。
3. 添加记录：类型 **A**，主机记录填 `blog`，记录值填服务器公网 IPv4，线路和 TTL 保持默认。用 `example.com` 本身时，阿里云填 `@`，华为云留空。Cloudflare 的 `Proxy status` 选 **DNS only（仅 DNS，灰色云朵）**。
4. 保存后回到向导按回车。安装器会启动网站，等待域名解析和证书，并检查能否正常打开。

对应页面：[阿里云：云解析 DNS → 公网权威解析 → 解析设置](https://help.aliyun.com/zh/dns/pubz-add-website-parsing) · [华为云：云解析服务 → 公网域名 → 管理解析](https://support.huaweicloud.com/usermanual-dns/dns_usermanual_06012.html) · 腾讯云：DNSPod → 我的域名 → 解析 → 添加记录（主机记录 `blog`，线路「默认」）· [Cloudflare：DNS → Records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)。

## 方法二：给向导一次性用的 DNS 凭据

只有在你手上已经有凭据，或要反复安装时，才值得用这条路。安装器只会读现有记录、必要时新增一条 A 记录并读回。已有相同记录会跳过；碰到不同 IP、旧 AAAA、CNAME、暂停记录或 Cloudflare 代理，会停下来，不覆盖。凭据只在输入的终端使用，不会回显，也不写进项目、容器或备份；证书续签不需要这些 DNS 凭据。

| 域名实际在哪解析 | 终端填什么 | 要给的权限 |
| --- | --- | --- |
| 阿里云云解析 DNS | `AccessKey ID` 和 `AccessKey Secret`；建议用 [RAM 用户](https://help.aliyun.com/zh/ram/user-guide/create-a-ram-user) | 目标域名的 `alidns:DescribeDomainRecords` / `alidns:AddDomainRecord`，[官方权限表](https://www.alibabacloud.com/help/en/dns/api-alidns-2015-01-09-ram) |
| 华为云云解析服务 | IAM 用户的 `Access Key ID` / `Secret Access Key`。如果账户需要项目范围，填 `华北-北京四` 的项目 ID。已有临时 IAM Token 的也可选择单独的 Token 入口 | `dns:zone:list`、`dns:recordset:list`、`dns:recordset:create`，按[查询公网域名](https://support.huaweicloud.com/api-dns/dns_api_62003.html)和[创建记录集](https://support.huaweicloud.com/api-dns/CreateRecordSet.html)配置最小授权 |
| Cloudflare DNS | 为该域名创建 [API Token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)；不用 Global API Key | Zone → Zone → Read；Zone → DNS → Edit；Resources 只包含这个域名 |
| 腾讯云 DNSPod | 控制台「访问管理 → API 密钥管理」里的 `SecretId` 和 `SecretKey`。建议用[子用户](https://cloud.tencent.com/document/product/598/13674)并只授 DNSPod 权限 | `dnspod:DescribeRecordList`、`dnspod:CreateRecord`，或预设策略 `QcloudDNSPodFullAccess`，见[授权策略语法](https://cloud.tencent.com/document/product/302/105718) |

向导还会问「托管域名」，这是控制台域名列表里的名称，例如 `example.com`，不一定等于你建站用的 `blog.example.com`。不要把主账号密钥、域名商登录密码或你自己的站点后台密码贴进去。若 Token 已过期、权限配置太麻烦，选手动加记录，效果一样。

## 已添加记录，还是打不开

- **浏览器还没连到你的机器：** 检查域名的 A 记录是否只指向预期的公网 IPv4；有没有旧 AAAA，或者把记录加在了不负责实际解析的平台。Cloudflare 要是橙色云朵，改为「仅 DNS」后等解析更新。
- **解析正确，证书还没拿到：** 检查公网能否到 `80` 和 `443`，用手机关闭 Wi-Fi 再访问。单机运行 `python3 site logs tls nginx`，双端的 TLS 日志在前台机上。[Caddy 自动 HTTPS 的条件](https://caddyserver.com/docs/automatic-https)。别用浏览器“忽略证书错误”作为上线方法。
- **证书通过但网站还是旧的：** 去后台看「网站发布」，或运行 `python3 site logs publisher`。不要删除 `.site` 重新来，更不要删除证书数据卷触发反复申请。

公网域名选项用于新安装。已有站点普通升级沿用原来的域名、端口和部署方式，不会替你搬家或自动上线。线上站点换域名前应先备份并另行安排迁移。
