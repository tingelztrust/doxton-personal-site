"""Collect beginner defaults without changing the server."""
import ipaddress
import os
import re
import socket

from public_dns import domain_name, public_ipv4

DEFAULT_EMAIL = 'admin@example.com'
PRIVATE_NETWORKS = tuple(map(ipaddress.IPv4Network, (
    '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', '127.0.0.0/8',
)))


def private_ip(value):
    try:
        address = ipaddress.IPv4Address(value)
    except ipaddress.AddressValueError:
        return False
    return any(address in network for network in PRIVATE_NETWORKS)


def email_ok(value):
    return bool(re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value))


def route_for(host):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as stream:
        stream.connect((host, 22))
        return stream.getsockname()[0]


def local_ip():
    connection = os.environ.get('SSH_CONNECTION', '').split()
    if len(connection) == 4 and private_ip(connection[2]):
        return connection[2]
    try:
        return route_for('1.1.1.1')
    except OSError:
        return '127.0.0.1'


def answer(ask, label, default, validate, error):
    while True:
        value = ask(f'{label} [{default}]：' if default else f'{label}：').strip() or default
        if validate(value):
            return value
        print(error)


def port_ok(value):
    return value.isascii() and value.isdecimal() and len(value) <= 5 and 1 <= int(value) <= 65535


def parse_answer(ask, prompt, parse):
    while True:
        try:
            return parse(ask(prompt))
        except ValueError as exc:
            print(exc)


def complete_inputs(args, ask=input, route_for=route_for, *, guided=False, offer_public=False):
    if guided:
        print('\n1/3 选安装方式\n  1 单机：网站和写作后台放在这一台。第一次搭站选它。\n'
              '  2 双端：还需要一台已能通过 SSH 登录的前台服务器。')
    if not args.mode:
        choice = (answer(ask, '选 1 或 2', '1', lambda s: s in ('1', '2'), '请输入 1 或 2。')
                  if guided else ((ask('安装方式：1 单机 / 2 双端 [1]：').strip() or '1') if ask else '1'))
        if choice not in ('1', '2'):
            raise ValueError('请选择 1（单机）或 2（双端）')
        args.mode = 'single' if choice == '1' else 'split'
    if guided:
        print('\n2/3 选访问地址')
    if guided and offer_public and not args.url and not getattr(args, 'public_domain', None):
        print('  1 只在局域网用：同一网络内用 IP 打开，不需要域名或额外软件。\n'
              '  2 用域名公开：需要公网 IPv4，且访客可连到服务器 80、443 端口。')
        access = answer(ask, '选 1 或 2', '1', lambda s: s in ('1', '2'), '请输入 1 或 2。')
        if access == '2':
            args.public_domain = parse_answer(ask, '访客打开的网站域名（例如 blog.example.com）：', domain_name)
            args.public_ip = parse_answer(ask, '提供网站的服务器公网 IPv4：', public_ipv4)
    public = getattr(args, 'public_domain', None)

    if args.mode == 'split':
        if not args.edge:
            if ask is None:
                raise ValueError('双端需要 --edge 用户@前台地址；也可以在终端直接运行 bash install.sh。')
            if guided:
                host = answer(ask, '前台服务器用于两机互通的私网 IPv4', '', private_ip,
                              '请填前台服务器的私网 IPv4，不能填公网地址。')
                user = answer(ask, '前台服务器的 SSH 登录名', 'debian',
                              lambda s: bool(re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*', s)), '请填用户名，不用填密码。')
            else:
                host = ask('前台（出口）服务器 IP：').strip()
                user = ask('前台 SSH 账号 [debian]：').strip() or 'debian'
            args.edge = user + '@' + host
        if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*', args.edge):
            raise ValueError('前台 SSH 地址格式为 用户@IPv4 或 用户@主机名。')
        host = args.edge.split('@', 1)[1]
        args.admin_host = args.admin_host or route_for(host)
        if guided and not args.url and not public:
            port = answer(ask, '前台网站端口', '8080', port_ok, '端口应为 1 到 65535 的数字。')
            args.url = f'http://{host}:{port}'
        if not public:
            args.url = args.url or f'http://{host}:8080'
        if guided:
            args.bind = args.bind or args.admin_host
            args.edge_bind = args.edge_bind or host
    elif not args.url and not public:
        picked = args.bind or local_ip()
        suggested = picked if private_ip(picked) else '127.0.0.1'
        if guided:
            if suggested == '127.0.0.1':
                print('没找到可推荐的私网地址。保留 127.0.0.1 时，只能在服务器本机或通过 SSH 转发打开。')
            suggested = answer(ask, '网站监听的内网/Tailscale IPv4', suggested, private_ip,
                               '请填写服务器的私网 IPv4，或用 127.0.0.1 只在本机打开。')
            if args.port is None:
                args.port = int(answer(ask, '网站端口', '8080', port_ok, '端口应为 1 到 65535 的数字。'))
            args.bind = args.bind or suggested
        args.url = f'http://{suggested}:{args.port or 8080}'
    if guided and not args.email:
        print('\n3/3 设置后台账号\n邮箱只用来登录，不会寄信。安装器会随机生成初始密码。')
        args.email = answer(ask, '管理员邮箱', DEFAULT_EMAIL, email_ok, '邮箱格式不对，例如 me@example.net。')
    return args
