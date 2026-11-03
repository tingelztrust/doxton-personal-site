#!/usr/bin/env python3
import argparse,getpass,json,os,re,secrets,shlex,shutil,socket,subprocess,sys,time,urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from deployment import make_compose,nginx_config
from migrations import migrate_schema
from wizard import complete_inputs
from remote_auth import RemoteAdmin
ROOT=Path(__file__).resolve().parents[1]
IMAGE='personal-site:0.1.0-rc.3'
DEFAULT_ADMIN_EMAIL='admin@example.com'
DEFAULT_ADMIN_PASSWORD='admin'
def run(args,**kw):return subprocess.run([str(x) for x in args],check=True,**kw)
def ensure_build_capacity():
    root=subprocess.check_output(['docker','info','--format','{{.DockerRootDir}}'],text=True).strip()
    free=shutil.disk_usage(root).free
    if free<3*1024**3:raise RuntimeError(f'Docker 数据分区空间不足：剩余 {free/1024**3:.2f} GiB，全量源码构建至少预留 3 GiB。未删除现有镜像、服务或数据。')
def private(path,text):
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists():path.read_bytes()
    path.write_text(text);path.chmod(0o600)
def compose(state,*args,**kw):return run(['docker','compose','--env-file',state/'secrets.env','-f',state/'compose.json',*args],**kw)
def address_for(host):
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:s.connect((host,22));return s.getsockname()[0]
def wait_site(url,timeout=420):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        try:
            with urllib.request.urlopen(url,timeout=5) as r:
                if r.status==200 and b'<html' in r.read(65536).lower():return
        except Exception:pass
        time.sleep(3)
    raise RuntimeError('Site not ready. Run ./site logs and ./site status; previous site/data were preserved.')
def sync_edge(state,c,secret):
    key=state/'edge_key';admin_key=state/'admin_key';remote=RemoteAdmin(state,c['edge_admin'])
    try:
        remote.connect()
        if not admin_key.exists():run(['ssh-keygen','-q','-t','ed25519','-N','','-C','personal-site-installer','-f',admin_key])
        payload={'project':c['project'],'port':c['edge_port'],'bind':c['edge_bind'],'public_key':key.with_suffix('.pub').read_text(),'admin_public_key':admin_key.with_suffix('.pub').read_text(),'admin_user':c['edge_admin'].split('@',1)[0],'bridge_key':secret['BRIDGE_KEY'],'backend':f"{c['bridge_bind']}:{c['bridge_port']}",'receiver':(ROOT/'services/publisher/receiver.py').read_text(),'deployment':(ROOT/'scripts/deployment.py').read_text()}
        remote.run_privileged((ROOT/'scripts/edge_bootstrap.py').read_text(),payload,ensure=(ROOT/'scripts/ensure-host.sh').read_text())
        for path in [key,state/'edge_known_hosts']:
            if os.getuid()==0:os.chown(path,1000,1000)
            elif os.getuid()!=1000:run(['sudo','chown','1000:1000',path])
    finally:remote.close()

def install(args):
    state=ROOT/'.site';state.mkdir(mode=0o700,exist_ok=True);state.chmod(0o700)
    if (state/'settings.json').exists():
        c=json.loads((state/'settings.json').read_text());c['image']=IMAGE;private(state/'settings.json',json.dumps(c,ensure_ascii=False,indent=2));print('Existing installation: configuration and content preserved; source release image selected.')
    else:
        complete_inputs(args)
        mode=args.mode
        origin=args.url
        u=urlsplit(origin)
        if u.scheme!='http' or not u.hostname or u.path not in ('','/') or u.query or u.fragment or u.username:raise ValueError('This release installer requires an http:// origin. For private verification use a Tailscale IP; do not publish HTTP admin on the Internet.')
        origin=origin.rstrip('/');port=args.port or (u.port if mode=='single' else 8081) or 80
        project=args.project or 'personal-site'
        if not re.fullmatch('[a-z][a-z0-9-]{2,25}',project):raise ValueError('Project must be 3–26 lowercase letters/digits/hyphens')
        bind=args.bind or '0.0.0.0';admin_host=args.admin_host or (address_for(u.hostname) if mode=='split' else u.hostname)
        c={'mode':mode,'project':project,'origin':origin,'admin_url':origin if mode=='single' else f'http://{admin_host}:{port}','port':port,'bind':bind,'image':IMAGE}
        secret={k:secrets.token_hex(32) for k in ('DB_PASSWORD','PAYLOAD_SECRET','GUESTBOOK_INTERNAL_KEY','BRIDGE_KEY')}
        private(state/'secrets.env',''.join(f'{k}={v}\n' for k,v in secret.items()))
        if mode=='split':
            edge=args.edge
            if not re.fullmatch(r'[a-zA-Z0-9_.-]+@[a-zA-Z0-9.-]+',edge):raise ValueError('Use user@host for edge SSH')
            host=edge.split('@',1)[1];backend=args.bridge_host or address_for(host);bridge_port=args.bridge_port
            c.update(bridge_bind=backend,bridge_port=bridge_port,edge_target='ps-'+project+'@'+host,edge_admin=edge,edge_port=u.port or 80,edge_bind=args.edge_bind or '0.0.0.0')
            key=state/'edge_key'
            if not key.exists():run(['ssh-keygen','-q','-t','ed25519','-N','','-C','personal-site-publication','-f',key])


        email=args.email or DEFAULT_ADMIN_EMAIL
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email):raise ValueError('A valid administrator email is required')
        password=getpass.getpass('管理员密码：') if args.prompt_password else DEFAULT_ADMIN_PASSWORD
        if not password or any(c in password for c in '\r\n'):raise ValueError('Administrator password must be non-empty and single-line')
        private(state/'init.env','INIT_ADMIN_EMAIL='+email+'\nINIT_ADMIN_PASSWORD='+password+'\nINIT_SITE_NAME=我的网站\nINIT_EMPTY_DATABASE=1\n')
        private(state/'access.txt','网站：'+origin+'\n后台：'+c['admin_url']+'/admin\n邮箱：'+email+'\n初始密码：'+password+'\n首次登录后请修改密码。此文件不可分享或提交。\n')
        private(state/'settings.json',json.dumps(c,ensure_ascii=False,indent=2))
    secret=dict(line.split('=',1) for line in (state/'secrets.env').read_text().splitlines() if '=' in line)
    if c['mode']=='split':sync_edge(state,c,secret)
    private(state/'nginx.conf',nginx_config('runtime:4322',secret['BRIDGE_KEY'],cms=True))
    private(state/'compose.json',json.dumps(make_compose(state,c),indent=2))
    for name in ['media','publish','publish/site']:
        p=state/'data'/name;p.mkdir(parents=True,exist_ok=True)
        uid=os.getuid()
        if uid!=1000:
            if uid==0:os.chown(p,1000,1000)
            else:run(['sudo','chown','1000:1000',p])
        p.chmod(0o755 if name.startswith('publish') else 0o750)
    if subprocess.run(['docker','image','inspect',c['image']],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode or args.rebuild:
        ensure_build_capacity()
        run(['docker','build','--progress=plain','-t',c['image'],'.'],cwd=ROOT)
    compose(state,'up','-d','postgres')
    deadline=time.monotonic()+120
    while time.monotonic()<deadline:
        if subprocess.run(['docker','compose','--env-file',state/'secrets.env','-f',state/'compose.json','exec','-T','postgres','pg_isready','-h','127.0.0.1','-U','site','-d','site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
        time.sleep(2)
    else:raise RuntimeError('PostgreSQL failed to become ready')
    migrate_schema(state,compose,ROOT)
    if not (state/'initialized').exists():
        if not (state/'init.env').exists():raise RuntimeError('Missing first-run state; refuse to overwrite existing content')
        compose(state,'run','--rm','--no-deps','--env-from-file',state/'init.env','-e','INIT_EMPTY_DATABASE=0','cms','node','--import=tsx/esm','/app/scripts/init.ts')
        (state/'initialized').write_text('initialized\n');(state/'init.env').unlink()
    compose(state,'up','-d','--wait','--wait-timeout','360')
    # Existing bind-mounted config changes do not trigger Compose recreation.
    compose(state,'exec','-T','nginx','nginx','-t')
    compose(state,'exec','-T','nginx','nginx','-s','reload')
    wait_site(c['origin'])
    with urllib.request.urlopen(c['origin']+'/api/site/config',timeout=20) as response:
        if response.status!=200:raise RuntimeError('前台与内容端的动态 API 未连通')
    print('安装验收：网站首页 HTTP 200，Payload 和发布器已启动。')
    print('网站：'+c['origin']);print('后台：'+c['admin_url']+'/admin');print('管理员初始凭据仅存于 '+str(state/'access.txt'))
def main():
    p=argparse.ArgumentParser(description='Personal site one-stop installer (private HTTP verification release)')
    p.add_argument('--mode',choices=['single','split']);p.add_argument('--url');p.add_argument('--project');p.add_argument('--port',type=int);p.add_argument('--bind');p.add_argument('--admin-host');p.add_argument('--email');p.add_argument('--prompt-password',action='store_true');p.add_argument('--edge');p.add_argument('--edge-bind');p.add_argument('--bridge-host');p.add_argument('--bridge-port',type=int,default=4322);p.add_argument('--rebuild',action='store_true')
    args=p.parse_args()
    try:install(args)
    except (ValueError,RuntimeError,subprocess.CalledProcessError) as e:print('安装未完成：'+str(e),file=sys.stderr);raise SystemExit(1)
if __name__=='__main__':main()
