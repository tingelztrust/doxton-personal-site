#!/usr/bin/env python3
# Consistent logical database + media backup; temporarily pause write-capable services.
import argparse,json,os,subprocess,tarfile,tempfile,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];STATE=ROOT/'.site'
def main():
 p=argparse.ArgumentParser();p.add_argument('--output');a=p.parse_args()
 output=Path(a.output).resolve() if a.output else ROOT.parent/('site-backup-'+time.strftime('%Y%m%d-%H%M%S')+'.tar.gz')
 if output.exists():raise SystemExit('Backup path exists; choose another filename')
 cmd=['docker','compose','--env-file',str(STATE/'secrets.env'),'-f',str(STATE/'compose.json')]
 active=subprocess.check_output(cmd+['ps','--status','running','--services'],text=True).split()
 writers=[s for s in ['publisher','runtime','cms'] if s in active]
 if writers:subprocess.run(cmd+['stop',*writers],check=True)
 try:
  with tempfile.TemporaryDirectory(dir=STATE,prefix='backup-') as temp:
   temp=Path(temp)
   with (temp/'database.dump').open('wb') as f:subprocess.run(cmd+['exec','-T','postgres','pg_dump','-U','site','-d','site','-Fc'],stdout=f,check=True)
   with tarfile.open(output,mode='x:gz') as tar:
    tar.add(temp/'database.dump',arcname='database.dump')
    for name in ['settings.json','secrets.env','access.txt']:
     if (STATE/name).exists():tar.add(STATE/name,arcname='config/'+name)
    tar.add(STATE/'data/media',arcname='media')
   output.chmod(0o600)
   with tarfile.open(output) as tar:
    names=tar.getnames();assert 'database.dump' in names and 'config/settings.json' in names
   print('Backup created and archive structure verified: '+str(output))
 finally:
  if writers:subprocess.run(cmd+['up','-d','--no-deps',*writers],check=True)
if __name__=='__main__':main()
