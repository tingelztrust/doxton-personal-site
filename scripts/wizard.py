# Installer prompts: one architecture choice, then frontend IP/account only.
import os,re,socket,subprocess
from urllib.parse import urlsplit
def route_for(host):
    family,kind,proto,_,target=socket.getaddrinfo(host,22,type=socket.SOCK_DGRAM)[0]
    with socket.socket(family,kind,proto) as stream:
        stream.connect(target);return stream.getsockname()[0]
def local_ip():
    try:
        result=subprocess.run(['tailscale','ip','-4'],capture_output=True,text=True,timeout=3)
        if result.returncode==0 and result.stdout.strip():return result.stdout.strip().splitlines()[0]
    except (OSError,subprocess.TimeoutExpired):pass
    connection=os.environ.get('SSH_CONNECTION','').split()
    return connection[2] if len(connection)==4 else route_for('1.1.1.1')
def complete_inputs(args,ask=input,route_for=route_for):
    if not args.mode:
        choice=ask('安装方式：1 单机 / 2 双端 [1]：').strip() or '1'
        if choice not in ('1','2'):raise ValueError('请选择 1（单机）或 2（双端）')
        args.mode='single' if choice=='1' else 'split'
    if args.mode=='split':
        if not args.edge:
            host=ask('前台（出口）服务器 IP：').strip()
            user=ask('前台 SSH 账号 [debian]：').strip() or 'debian'
            if not re.fullmatch(r'[a-zA-Z0-9_.-]+',host) or not re.fullmatch(r'[a-zA-Z0-9_.-]+',user):raise ValueError('请输入有效前台 IPv4/主机名与 SSH 账号')
            args.edge=user+'@'+host
        host=args.edge.split('@',1)[1]
        args.url=args.url or 'http://'+host+':8080'
        args.admin_host=args.admin_host or route_for(host)
    else:args.url=args.url or 'http://'+local_ip()+':'+str(args.port or 8080)
    return args
