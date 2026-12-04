#!/usr/bin/env python3
# Restore into an unused source checkout. Never overwrite the current installation.
import argparse,json,os,shutil,subprocess,tarfile,tempfile,time,urllib.request
from pathlib import Path
from deployment import make_compose,nginx_config
ROOT=Path(__file__).resolve().parents[1]
def isolated_settings(previous,args):
 c={key:value for key,value in previous.items() if key not in ('public_domain','public_ip')}
 c.update(mode='single',origin=args.url,admin_url=args.url,port=args.port,bind=args.bind,project=args.project)
 return c
def main():
 p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--to',required=True);p.add_argument('--url',required=True);p.add_argument('--bind',default='127.0.0.1');p.add_argument('--port',type=int,required=True);p.add_argument('--project',default='site-restored');a=p.parse_args()
 target=Path(a.to).resolve();state=target/'.site'
 if not (target/'Dockerfile').is_file() or state.exists():raise SystemExit('Target must be a separate unused source checkout; refusing to overwrite existing data')
 state.mkdir(mode=0o700)
 with tarfile.open(a.archive,'r:gz') as tar:
  members=tar.getmembers()
  if sum(m.size for m in members)>4*1024**3:raise SystemExit('Backup exceeds restore safety limit')
  for m in members:
   if m.name.startswith('/') or '..' in Path(m.name).parts or not (m.isfile() or m.isdir()):raise SystemExit('Unsafe backup entry')
  with tempfile.TemporaryDirectory(dir=state) as temp:
   temp=Path(temp);tar.extractall(temp,members=members,filter='data')
   for name in ['settings.json','secrets.env','access.txt']:
    if (temp/'config'/name).exists():shutil.copy2(temp/'config'/name,state/name);(state/name).chmod(0o600)
   c=isolated_settings(json.loads((state/'settings.json').read_text()),a)
   (state/'settings.json').write_text(json.dumps(c,indent=2));secret=dict(line.split('=',1) for line in (state/'secrets.env').read_text().splitlines() if '=' in line)
   (state/'nginx.conf').write_text(nginx_config('runtime:4322',secret['BRIDGE_KEY'],True));(state/'nginx.conf').chmod(0o600)
   (state/'data').mkdir();shutil.copytree(temp/'media',state/'data/media');(state/'data/publish/site').mkdir(parents=True)
   if os.getuid()==0:
    for base in ['media','publish']:
     for obj in [state/'data'/base,*(state/'data'/base).rglob('*')]:os.chown(obj,1000,1000)
   (state/'compose.json').write_text(json.dumps(make_compose(state,c),indent=2))
   cmd=['docker','compose','--env-file',str(state/'secrets.env'),'-f',str(state/'compose.json')]
   subprocess.run(cmd+['up','-d','postgres'],check=True)
   for _ in range(60):
    if subprocess.run(cmd+['exec','-T','postgres','pg_isready','-h','127.0.0.1','-U','site','-d','site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
    time.sleep(2)
   else:raise SystemExit('Restore database not ready')
   with (temp/'database.dump').open('rb') as f:subprocess.run(cmd+['exec','-T','postgres','pg_restore','-U','site','-d','site','--exit-on-error','--no-owner','--no-privileges'],stdin=f,check=True)
   subprocess.run(cmd+['run','--rm','--no-deps','-e','RELOCATE_SITE_URL=1','cms','node','--import=tsx/esm','/app/scripts/init.ts'],check=True)
   (state/'initialized').write_text('restored\n')
   subprocess.run(cmd+['up','-d','--wait','--wait-timeout','360'],check=True)
 print('Restore started in isolated checkout: '+str(target));print('Verify actual content and media at '+a.url)
if __name__=='__main__':main()
