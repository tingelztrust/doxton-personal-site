# Idempotent administrator SSH installation/update. Publication key has no general shell.
import json,os,pwd,re,subprocess,sys
from pathlib import Path
def main():
    d=json.load(sys.stdin);project=d['project']
    if os.geteuid()!=0:raise SystemExit('前台安装需要 root 权限，请使用 root 或具有 sudo 权限的 SSH 账号')
    if not re.fullmatch('[a-z][a-z0-9-]{2,25}',project):raise ValueError('Invalid project')
    admin_key=d.get('admin_public_key')
    if admin_key:
        import ipaddress
        if not re.fullmatch(r'ssh-ed25519 [A-Za-z0-9+/=]+(?: [^\r\n]*)?',admin_key.strip()):raise ValueError('Invalid administrator public key')
        source=os.environ.get('PS_ADMIN_SOURCE','');ipaddress.ip_address(source)
        account=pwd.getpwnam(d['admin_user']);home=Path(account.pw_dir);ssh=home/'.ssh';ssh.mkdir(mode=0o700,exist_ok=True);os.chown(ssh,account.pw_uid,account.pw_gid)
        auth=ssh/'authorized_keys';previous=auth.read_text() if auth.exists() else ''
        line='from="'+source+'",restrict '+admin_key.strip()
        if line not in previous.splitlines():
            backup=ssh/('authorized_keys.before-personal-site-'+project)
            if auth.exists() and not backup.exists():backup.write_text(previous);backup.chmod(0o600);os.chown(backup,account.pw_uid,account.pw_gid)
            auth.write_text(previous+('' if not previous or previous.endswith('\n') else '\n')+line+'\n')
        auth.chmod(0o600);os.chown(auth,account.pw_uid,account.pw_gid)
    root=Path('/srv/personal-site-edge-'+project);root.mkdir(parents=True,exist_ok=True);root.chmod(0o755)
    (root/'deployment.py').write_text(d['deployment'])
    sys.path.insert(0,str(root));from deployment import caddy_config,edge_compose,nginx_config
    account='ps-'+project
    try:uid=pwd.getpwnam(account).pw_uid
    except KeyError:
        subprocess.run(['useradd','--system','--create-home','--home-dir',str(root/'account'),'--shell','/bin/sh',account],check=True);uid=pwd.getpwnam(account).pw_uid
    gid=pwd.getpwnam(account).pw_gid
    site=root/'site';site.mkdir(exist_ok=True);os.chown(site,uid,gid);site.chmod(0o755)
    home=root/'account';home.mkdir(exist_ok=True);os.chown(home,uid,gid);home.chmod(0o700)
    ssh=home/'.ssh';ssh.mkdir(exist_ok=True);os.chown(ssh,uid,gid);ssh.chmod(0o700)
    key=d['public_key'].strip()
    if not re.fullmatch(r'ssh-ed25519 [A-Za-z0-9+/=]+(?: [^\r\n]*)?',key):raise ValueError('Invalid publication public key')
    auth=ssh/'authorized_keys';auth.write_text(f'restrict,command="/usr/bin/python3 {root}/receiver.py" '+key+'\n');os.chown(auth,uid,gid);auth.chmod(0o600)
    (root/'receiver.py').write_text(d['receiver']);(root/'receiver.py').chmod(0o644)
    domain=d.get('public_domain')
    if domain:
        (root/'Caddyfile').write_text(caddy_config(domain))
    (root/'nginx.conf').write_text(nginx_config(d['backend'],d['bridge_key'],https=bool(domain)));(root/'nginx.conf').chmod(0o600)
    (root/'compose.json').write_text(json.dumps(edge_compose(root,d['port'],d['bind'],project+'-edge',domain=domain),indent=2))
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'up','-d'],check=True)
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'exec','-T','nginx','nginx','-t'],check=True)
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'exec','-T','nginx','nginx','-s','reload'],check=True)
    print(json.dumps({'ok':True,'account':account,'root':str(root)}))
if __name__=='__main__':main()
