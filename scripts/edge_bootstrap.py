# Idempotent administrator SSH installation/update. Publication key has no general shell.
import json,os,pwd,re,subprocess,sys
from pathlib import Path
def main():
    d=json.load(sys.stdin);project=d['project']
    if os.geteuid()!=0:raise SystemExit('Edge installation requires root SSH or passwordless sudo')
    if not re.fullmatch('[a-z][a-z0-9-]{2,25}',project):raise ValueError('Invalid project')
    root=Path('/srv/personal-site-edge-'+project);root.mkdir(parents=True,exist_ok=True);root.chmod(0o755)
    (root/'deployment.py').write_text(d['deployment'])
    sys.path.insert(0,str(root));from deployment import edge_compose,nginx_config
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
    (root/'nginx.conf').write_text(nginx_config(d['backend'],d['bridge_key']));(root/'nginx.conf').chmod(0o600)
    (root/'compose.json').write_text(json.dumps(edge_compose(root,d['port'],d['bind'],project+'-edge'),indent=2))
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'up','-d'],check=True)
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'exec','-T','nginx','nginx','-t'],check=True)
    subprocess.run(['docker','compose','-f',str(root/'compose.json'),'exec','-T','nginx','nginx','-s','reload'],check=True)
    print(json.dumps({'ok':True,'account':account,'root':str(root)}))
if __name__=='__main__':main()
