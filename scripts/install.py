#!/usr/bin/env python3
import argparse
import getpass
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import warnings
from pathlib import Path
from urllib.parse import urlsplit

from deployment import caddy_config, make_compose, nginx_config
from migrations import migrate_schema
from public_dns import domain_name, ensure_record, provider, public_ipv4
from remote_auth import RemoteAdmin
from wizard import DEFAULT_EMAIL, answer, complete_inputs, email_ok, parse_answer, private_ip, route_for

ROOT = Path(__file__).resolve().parents[1]
IMAGE = 'personal-site:0.1.0-rc.6'
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def run(args, **kwargs):
    return subprocess.run([str(x) for x in args], check=True, **kwargs)


def progress(step, message):
    print(f'[{step}/6] {message}', flush=True)


def ensure_host():
    for check in (['docker', 'compose', 'version'], ['docker', 'info']):
        if not shutil.which('ssh') or not shutil.which('docker') or subprocess.run(
            check, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        ).returncode:
            run(['sh', ROOT / 'scripts/ensure-host.sh'])
            return


def ensure_build_capacity():
    root = subprocess.check_output(['docker', 'info', '--format', '{{.DockerRootDir}}'], text=True).strip()
    free = shutil.disk_usage(root).free
    if free < 3 * 1024**3:
        raise RuntimeError(f'Docker 数据分区空间不足：剩余 {free / 1024**3:.2f} GiB，全量源码构建至少预留 3 GiB。未删除现有镜像、服务或数据。')


def private(path, text):
    # Keep the inode: an existing container may have mounted this file.
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as stream:
        os.fchmod(stream.fileno(), 0o600)
        stream.write(text)


def compose_command(state):
    return ['docker', 'compose', '--env-file', state / 'secrets.env', '-f', state / 'compose.json']


def compose(state, *args, **kwargs):
    return run([*compose_command(state), *args], **kwargs)


def resolved_addresses(host):
    return {info[4][0] for info in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}


def wait_site(url, timeout=420, expected_ip=None):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if expected_ip and resolved_addresses(urlsplit(url).hostname) != {expected_ip}:
                time.sleep(3)
                continue
            with HTTP.open(url, timeout=5) as response:
                if response.status == 200 and b'<html' in response.read(65536).lower():
                    return
        except OSError:
            pass
        time.sleep(3)
    if expected_ip:
        raise RuntimeError(f'公网地址 {url} 尚未通过检查。请核对 A 记录只指向 {expected_ip}、没有旧 AAAA/代理、80/443 能从外网访问。单机可运行 python3 site logs tls nginx；双端请在前台看 tls 和 nginx 容器日志。修正后回本目录继续。')
    raise RuntimeError('网站首页还没生成。先运行 python3 site logs publisher 查看原因。')


def sync_edge(state, c, secret):
    key = state / 'edge_key'
    admin_key = state / 'admin_key'
    remote = RemoteAdmin(state, c['edge_admin'])
    try:
        remote.connect()
        if not admin_key.exists():
            run(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-C', 'personal-site-installer', '-f', admin_key])
        payload = {
            'project': c['project'], 'port': c['edge_port'], 'bind': c['edge_bind'],
            'public_key': key.with_suffix('.pub').read_text(),
            'admin_public_key': admin_key.with_suffix('.pub').read_text(), 'admin_user': c['edge_admin'].split('@', 1)[0],
            'bridge_key': secret['BRIDGE_KEY'], 'backend': f"{c['bridge_bind']}:{c['bridge_port']}",
            'receiver': (ROOT / 'services/publisher/receiver.py').read_text(),
            'deployment': (ROOT / 'scripts/deployment.py').read_text(),
            'public_domain': c.get('public_domain'),
        }
        remote.run_privileged((ROOT / 'scripts/edge_bootstrap.py').read_text(), payload,
                              ensure=(ROOT / 'scripts/ensure-host.sh').read_text())
        for path in (key, state / 'edge_known_hosts'):
            if os.getuid() == 0:
                os.chown(path, 1000, 1000)
            elif os.getuid() != 1000:
                run(['sudo', 'chown', '1000:1000', path])
    finally:
        remote.close()


def safe_bind(host, value, flag):
    if value:
        return value
    ip = socket.gethostbyname(host)
    if not private_ip(ip):
        raise ValueError(f'不会自动监听公网地址 {ip}。请使用内网/Tailscale 地址；已有反向代理时可显式设置 {flag}。')
    return ip


def new_settings(args):
    public = getattr(args, 'public_domain', None)
    public_ip = None
    given_ip = getattr(args, 'public_ip', None)
    split = args.mode == 'split'
    if public:
        if args.url or (not split and (args.port is not None or args.bind)):
            raise ValueError('公网域名模式固定使用 80/443；不要同时填写 --url，单机不使用 --port 或 --bind。')
        public = domain_name(public)
        public_ip = public_ipv4(given_ip)
        origin = 'https://' + public
        url_port = 80
        hostname = public
    else:
        if given_ip:
            raise ValueError('--public-ip 需与 --public-domain 一起使用。')
        parsed = urlsplit(args.url)
        if (parsed.scheme != 'http' or not parsed.hostname or parsed.username is not None
                or ':' in parsed.hostname or parsed.path not in ('', '/') or parsed.query or parsed.fragment):
            raise ValueError('请用 http://私网IPv4:端口 或 http://私网主机名:端口，不带路径。')
        url_port = parsed.port if parsed.port is not None else 80
        origin = args.url.rstrip('/')
        hostname = parsed.hostname
    port = args.port if args.port is not None else (8081 if split else url_port)
    if not 1 <= port <= 65535 or not 1 <= url_port <= 65535:
        raise ValueError('端口应为 1 到 65535。')
    if not split and port != url_port:
        raise ValueError('单机的 --port 与 --url 里的端口必须一致。')
    project = args.project or 'personal-site'
    if not re.fullmatch(r'[a-z][a-z0-9-]{2,25}', project):
        raise ValueError('--project 需要 3–26 个小写字母、数字或连字符，以字母开头。')
    admin_host = args.admin_host if split else hostname
    bind = '0.0.0.0' if public and not split else safe_bind(admin_host, args.bind, '--bind')
    settings: dict = dict(mode=args.mode, project=project, origin=origin,
                    admin_url=f'http://{admin_host}:{port}' if split else origin,
                    port=port, bind=bind, image=IMAGE)
    if split:
        host = args.edge.split('@', 1)[1]
        if not 1 <= args.bridge_port <= 65535:
            raise ValueError('--bridge-port 应为 1 到 65535。')
        bridge = args.bridge_host or route_for(host)
        if public and not all(private_ip(socket.gethostbyname(address)) for address in (bind, admin_host, bridge, host)):
            raise ValueError('双端公网模式只公开前台；两机的 SSH、后台和动态接口要用私网地址。')
        settings.update(bridge_bind=bridge, bridge_port=args.bridge_port,
                        edge_target=f'ps-{project}@{host}', edge_admin=args.edge, edge_port=url_port,
                        edge_bind='0.0.0.0' if public else safe_bind(host, args.edge_bind, '--edge-bind'))
    if public:
        settings.update(public_domain=public,public_ip=public_ip)
    return settings


def preflight_new(c):
    used = subprocess.check_output(['docker', 'ps', '-aq', '--filter',
                                    f"label=com.docker.compose.project={c['project']}"], text=True)
    if used.strip():
        raise ValueError(f"已有同名 Docker 项目 {c['project']}。请回原安装目录，或使用 --project 给新站取另一个名字。")
    bindings = [(c['bind'], c['port'])]
    if c['mode'] == 'split':
        bindings.append((c['bridge_bind'], c['bridge_port']))
    elif c.get('public_domain'):
        bindings.append((c['bind'], 443))
    if len(set(bindings)) != len(bindings):
        raise ValueError('内容端的后台端口和动态接口端口不能相同。')
    for ip, port in bindings:
        with socket.socket() as probe:
            try:
                probe.bind((ip, port))
            except OSError as exc:
                raise ValueError(f'不能监听 {ip} 的端口 {port}（{exc.strerror}）。检查 IP 是否属于这台服务器、换个端口后重试。') from exc


def create_state(state, c, email, password):
    if c['mode'] == 'split':
        key = state / 'edge_key'
        if not key.exists():
            run(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-C', 'personal-site-publication', '-f', key])
    secret = {key: secrets.token_hex(32) for key in ('DB_PASSWORD', 'PAYLOAD_SECRET', 'GUESTBOOK_INTERNAL_KEY', 'BRIDGE_KEY')}
    private(state / 'secrets.env', ''.join(f'{key}={value}\n' for key, value in secret.items()))
    private(state / 'init.env', f'INIT_ADMIN_EMAIL={email}\nINIT_ADMIN_PASSWORD={password}\nINIT_SITE_NAME=我的网站\n')
    private(state / 'access.txt', f"网站：{c['origin']}\n后台：{c['admin_url']}/admin\n邮箱：{email}\n初始密码：{password}\n"
            '如果你已在后台换过密码，请用后来设置的密码。此文件不可分享。\n')


def show_plan(c, email, existing):
    print('\n请核对：')
    print('  ' + ('继续安装或升级，沿用已有设置与账号。升级前请先备份。' if existing else
                  ('单机安装' if c['mode'] == 'single' else '双端安装')))
    print(f"  网站：{c['origin']}\n  后台：{c['admin_url']}/admin\n  安装目录：{ROOT}")
    if not existing:
        print(f'  管理员邮箱：{email}')
    if c['mode'] == 'split':
        print(f"  前台 SSH：{c['edge_admin']}（如需密码，会单独提示，不会回显）")
    if c.get('public_domain'):
        print(f"  公网 DNS 记录：{c['public_domain']} → {c['public_ip']}（A 记录）。网站入口将使用公网 80/443。")
        print('  会自动申请和续签 HTTPS 证书，不会修改云安全组、路由器或系统防火墙。')
    else:
        print('  确认后才准备 Docker 依赖和站点。局域网模式不会开放公网入口。')


def setup_dns(c, ask=None):
    domain, ip = c['public_domain'], c['public_ip']
    print(f'网站需要一条 DNS 记录：{domain} → {ip}（A 记录）。在实际负责解析这个域名的平台操作。')
    if ask is None:
        return
    print('  1 我自己加 / 已添加（推荐，不需要密钥）\n  2 阿里云 AccessKey\n'
          '  3 华为云 AK/SK\n  4 Cloudflare API Token\n  5 华为云 IAM Token（已有时可用）\n  6 腾讯云 SecretId / SecretKey（DNSPod）')
    option = answer(ask, '选域名解析方式', '1', lambda s: s in ('1','2','3','4','5','6'), '请输入 1 到 6。')
    if option == '1':
        print('请在域名控制台添加 A 记录；已有相同记录不用再加。若使用 Cloudflare，请选「仅 DNS」。')
        ask('在控制台保存后按回车继续：')
        return
    root = parse_answer(ask, 'DNS 控制台里的托管域名（例如 example.com）：', domain_name)
    methods = {'2':('aliyun', ('AccessKey ID','AccessKey Secret')),
               '3':('huawei', ('Access Key ID','Secret Access Key')),
               '4':('cloudflare', ('API Token',)), '5':('huaweitoken', ('IAM Token',)),
               '6':('tencent', ('SecretId', 'SecretKey'))}
    method, labels = methods[option]
    if not sys.stdin.isatty():
        raise ValueError('请输入凭据前，先用本机终端或 SSH 终端打开向导；不从管道接收 DNS 密钥。')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        try:
            values = tuple(getpass.getpass(label + '（不显示、不保存）：').strip() for label in labels)
        except getpass.GetPassWarning:
            raise ValueError('当前终端无法隐藏输入，已停止读取凭据。请换终端或选手动添加。') from None
    if not all(values):
        raise ValueError('凭据不能为空。也可以重开向导，选择手动添加。')
    if option == '3':
        values += (ask('华北-北京四项目 ID（没有或不清楚直接回车）：').strip(),)
    read, create = provider(method, root, domain, *values)
    if ensure_record(read, create, ip):
        print('已新增并从域名商接口读回 A 记录。等公网 DNS 生效后才能拿到证书。')
    else:
        print('已有相同 A 记录，未修改。')


def install(args, *, guided=False, ask=input):
    state = ROOT / '.site'
    settings = state / 'settings.json'
    existing = settings.exists()
    password = ''
    if existing:
        c = json.loads(settings.read_text())
        if getattr(args, 'public_domain', None) and (domain_name(args.public_domain) != c.get('public_domain')
                or public_ipv4(args.public_ip) != c.get('public_ip')):
            raise ValueError('这个目录已经装过站点。不能通过重跑安装切换公网模式或修改域名、IP。')
        c['image'] = IMAGE
        email = None
    else:
        complete_inputs(args, ask=ask if guided else None, guided=guided, offer_public=True)
        c = new_settings(args)
        email = args.email or DEFAULT_EMAIL
        if not email_ok(email):
            raise ValueError('管理员邮箱格式不对，例如 me@example.net。')
    if guided:
        show_plan(c, email, existing)
        if ask('按 Y 开始，直接回车取消 [y/N]：').strip().lower() not in ('y', 'yes'):
            print('已取消，没改动站点。')
            return
    if not existing:
        password = getpass.getpass('请输入至少 12 个字符的后台密码（不回显）：') if args.prompt_password else secrets.token_urlsafe(24)
        if len(password) < 12 or any(char in password for char in '\r\n\x00'):
            raise ValueError('后台密码至少 12 个字符，且不能包含换行。')

    progress(1, '检查服务器、Docker 和端口')
    ensure_host()
    if not existing:
        preflight_new(c)
        if c.get('public_domain'):
            setup_dns(c, ask if guided else None)
    state.mkdir(mode=0o700, exist_ok=True)
    state.chmod(0o700)
    if not existing:
        create_state(state, c, email, password)
    private(settings, json.dumps(c, ensure_ascii=False, indent=2))

    progress(2, '准备配置' + ('，并连接独立前台' if c['mode'] == 'split' else ''))
    secret = dict(line.split('=', 1) for line in (state / 'secrets.env').read_text().splitlines() if '=' in line)
    if c['mode'] == 'split':
        sync_edge(state, c, secret)
    local_tls = bool(c.get('public_domain') and c['mode'] == 'single')
    if local_tls:
        private(state / 'Caddyfile', caddy_config(c['public_domain']))
    private(state / 'nginx.conf', nginx_config('runtime:4322', secret['BRIDGE_KEY'], cms=True, https=local_tls))
    private(state / 'compose.json', json.dumps(make_compose(state, c), indent=2))
    for name in ('media', 'publish', 'publish/site'):
        path = state / 'data' / name
        path.mkdir(parents=True, exist_ok=True)
        uid = os.getuid()
        if uid == 0:
            os.chown(path, 1000, 1000)
        elif uid != 1000:
            run(['sudo', 'chown', '1000:1000', path])
        path.chmod(0o755 if name.startswith('publish') else 0o750)

    progress(3, '准备应用镜像（第一次下载和构建通常最久）')
    if subprocess.run(['docker', 'image', 'inspect', c['image']], stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL).returncode or args.rebuild:
        ensure_build_capacity()
        run(['docker', 'build', '--progress=plain', '-t', c['image'], '.'], cwd=ROOT)
    progress(4, '启动数据库，为新站创建后台账号；已有站点保留账号与内容')
    compose(state, 'up', '-d', 'postgres')
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        ready = subprocess.run([*compose_command(state), 'exec', '-T', 'postgres', 'pg_isready', '-h', '127.0.0.1',
                                '-U', 'site', '-d', 'site'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if ready.returncode == 0:
            break
        time.sleep(2)
    else:
        raise RuntimeError('数据库没有就绪。运行 python3 site logs postgres 查看原因。')
    migrate_schema(state, compose, ROOT)
    init_file = state / 'init.env'
    initialized = state / 'initialized'
    if not initialized.exists():
        if not init_file.exists():
            raise RuntimeError('找不到首次安装的账号配置；已停止，避免覆盖现有数据。')
        # Forward literal values, not Compose dotenv interpolation or secrets in command arguments.
        raw_init = dict(line.split('=', 1) for line in init_file.read_text().split('\n') if '=' in line)
        init_keys = ['INIT_ADMIN_EMAIL', 'INIT_ADMIN_PASSWORD', 'INIT_SITE_NAME']
        init_env = {key: raw_init[key] for key in init_keys}
        flags = [flag for key in init_keys for flag in ('-e', key)]
        compose(state, 'run', '--rm', '--no-deps', *flags, 'cms', 'node', '--import=tsx/esm', '/app/scripts/init.ts',
                env={**os.environ, **init_env})
        initialized.write_text('initialized\n')
        init_file.unlink()
    progress(5, '启动后台，发布第一版网站')
    compose(state, 'up', '-d', '--wait', '--wait-timeout', '360')
    compose(state, 'exec', '-T', 'nginx', 'nginx', '-t')
    compose(state, 'exec', '-T', 'nginx', 'nginx', '-s', 'reload')

    progress(6, '检查网站首页、公开接口和后台登录页')
    if c.get('public_domain'):
        print('正在等待 DNS 生效和 HTTPS 证书。首次申请可能需要等几分钟。', flush=True)
    wait_site(c['origin'], expected_ip=c.get('public_ip'))
    try:
        with HTTP.open(c['origin'] + '/api/site/config', timeout=20) as response:
            if response.status != 200 or not isinstance(json.load(response), dict):
                raise ValueError('不是网站的配置响应')
        with HTTP.open(c['admin_url'] + '/admin/login', timeout=20) as response:
            if response.status != 200 or b'<html' not in response.read(65536).lower():
                raise ValueError('不是后台登录页面')
    except (OSError, ValueError) as exc:
        raise RuntimeError(f'首页已就绪，但公开接口或后台访问失败：{exc}。运行 python3 site logs nginx cms runtime 排查。') from exc
    print(f"\n安装完成。\n网站：{c['origin']}\n后台：{c['admin_url']}/admin")
    print('在这个终端运行 python3 site login 查看初始登录资料。登录后，打开工作台里的新手入门。')


def main():
    parser = argparse.ArgumentParser(description='安装个人网站（局域网或公网域名 HTTPS）。不带参数时进入引导。')
    parser.add_argument('--mode', choices=['single', 'split'], help='单机 / 双端')
    parser.add_argument('--url', help='网站 HTTP 地址，包含实际端口')
    parser.add_argument('--public-domain', help='公网网站域名（命令行方式请先手动添加 DNS A 记录）')
    parser.add_argument('--public-ip', help='域名指向的服务器公网 IPv4')
    parser.add_argument('--project', help='Docker 项目名；同一台机器装多个站时要分别指定')
    parser.add_argument('--port', type=int, help='内容端监听端口')
    parser.add_argument('--bind', help='内容端监听的 IPv4')
    parser.add_argument('--admin-host', help='双端的后台地址，不含协议与端口')
    parser.add_argument('--email', help='新站后台登录邮箱')
    parser.add_argument('--prompt-password', action='store_true', help='自行输入后台密码（默认随机生成）')
    parser.add_argument('--edge', help='双端的 SSH 登录目标：用户@地址')
    parser.add_argument('--edge-bind', help='独立前台监听的 IPv4')
    parser.add_argument('--bridge-host', help='双端的内容端接口 IPv4')
    parser.add_argument('--bridge-port', type=int, default=4322, help='双端的内容端接口端口')
    parser.add_argument('--rebuild', action='store_true', help='强制按当前源码重建镜像')
    args = parser.parse_args()
    try:
        if not sys.stdin.isatty() and len(sys.argv) == 1:
            parser.error('请在 SSH 或本机终端运行 bash install.sh 进入向导；自动化请明确指定 --mode。')
        install(args, guided=sys.stdin.isatty() and len(sys.argv) == 1)
    except (KeyboardInterrupt, EOFError):
        print('\n安装已中断；若已经开始写入，可回这个目录继续。', file=sys.stderr)
        raise SystemExit(130) from None
    except (ValueError, RuntimeError, OSError, subprocess.CalledProcessError, KeyError) as exc:
        print(f'安装未完成：{exc}\n请先看上面的错误，不要删除 .site；修复后在同一个目录再次运行。', file=sys.stderr)
        raise SystemExit(1) from None


if __name__ == '__main__':
    main()
