"""Anonymous CMS snapshot -> static build -> atomic local/SSH release."""
import concurrent.futures, hashlib, http.server, io, json, os, shutil, subprocess, tarfile, tempfile, threading, time, urllib.request
from pathlib import Path
from receiver import publish, rollback
STATE=Path(os.environ.get('STATE_DIR','/state'))
CMS=os.environ.get('PAYLOAD_URL','http://cms:3000').rstrip('/')
MODE=os.environ.get('DEPLOY_MODE','single')
state={'state':'waiting','lastSuccess':None,'lastFailure':None,'lastAttempt':None,'release':None}
mutex=threading.Lock();wake=threading.Event();last_digest=None

def now():return time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
def save():
    STATE.mkdir(parents=True,exist_ok=True)
    tmp=STATE/'status.new';tmp.write_text(json.dumps(state,ensure_ascii=False));os.replace(tmp,STATE/'status.json')
def get(path):
    with urllib.request.urlopen(CMS+path,timeout=15) as response:
        return json.load(response)
def snapshot():
    result={}
    for slug in ('site-settings','homepage','license'):result['global:'+slug]=get('/api/globals/'+slug+'?depth=2')
    for slug in ('posts','moments','pages','categories','tags','social-links','music','media'):
        result[slug]=[]
        for page in range(1,51):
            data=get(f'/api/{slug}?depth=1&limit=100&page={page}&sort=id');result[slug]+=data['docs']
            if not data.get('hasNextPage'):break
        else:raise ValueError('Content exceeds snapshot pagination limit')
    result['guestbook']=get('/api/guestbook/public')
    return hashlib.sha256(json.dumps(result,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def ssh(command,data=None):
    args=['ssh','-i','/run/secrets/edge_key','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile=/run/secrets/edge_known_hosts','-o','ConnectTimeout=15',os.environ['EDGE_TARGET'],command]
    p=subprocess.run(args,input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=300)
    if p.returncode:raise RuntimeError('Remote release failed: '+p.stderr.decode(errors='replace')[-600:]+p.stdout.decode(errors='replace')[-600:])
    result=json.loads(p.stdout)
    if not result.get('ok'):raise RuntimeError(str(result))
    return result
def release():
    root=STATE/'build';shutil.rmtree(root,ignore_errors=True);root.mkdir(parents=True)
    # Astro 7 renames prerender assets; output must share the source overlay filesystem.
    out=Path('/app/apps/web/dist');shutil.rmtree(out,ignore_errors=True)
    env=os.environ.copy();env['ASTRO_TELEMETRY_DISABLED']='1'
    p=subprocess.run(['npm','run','build','--','--outDir',str(out)],cwd='/app/apps/web',env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=300)
    if p.returncode:raise RuntimeError('构建失败，原网站未替换。\n'+p.stdout.decode(errors='replace')[-3500:])
    with tempfile.TemporaryFile() as archive:
        with tarfile.open(fileobj=archive,mode='w:gz') as tar:
            for f in sorted(out.rglob('*')):
                if f.is_symlink():raise ValueError('Symlink in built output')
                if f.is_file():tar.add(f,arcname=f.relative_to(out),recursive=False)
        archive.seek(0);data=archive.read();digest=hashlib.sha256(data).hexdigest()
        result=ssh('publish '+digest,data) if MODE=='split' else publish(STATE/'site',io.BytesIO(data),digest)
    shutil.rmtree(root,ignore_errors=True)
    return result
class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def answer(self,status,data):
        content=json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(content)));self.end_headers();self.wfile.write(content)
    def do_GET(self):
        if self.path!='/status':return self.answer(404,{'error':'not_found'})
        return self.answer(200,{**state,'lastError':(state.get('lastFailure') or {}).get('message'),'revision':state.get('release'),'lastChecked':now(),'target':MODE})
    def do_POST(self):
        if self.path=='/retry':wake.set();return self.answer(202,{'queued':True})
        if self.path!='/rollback':return self.answer(404,{'error':'not_found'})
        if not mutex.acquire(blocking=False):return self.answer(409,{'error':'publish_in_progress'})
        try:
            result=ssh('rollback') if MODE=='split' else rollback(STATE/'site')
            state.update(state='rolled_back',release=result['release']);save();return self.answer(200,result)
        except Exception as error:return self.answer(409,{'error':str(error)})
        finally:mutex.release()
def main():
    global last_digest
    STATE.mkdir(parents=True,exist_ok=True)
    if (STATE/'status.json').exists():
        try:state.update(json.loads((STATE/'status.json').read_text()));last_digest=state.get('fingerprint')
        except (ValueError,OSError):pass
    threading.Thread(target=http.server.ThreadingHTTPServer(('0.0.0.0',4331),Handler).serve_forever,daemon=True).start()
    delay=10;force=not state.get('lastSuccess')
    while True:
        try:
            digest=snapshot()
            if digest!=last_digest or force:
                with mutex:
                    state.update(state='building',lastAttempt=now());save()
                    result=release();last_digest=digest
                    state.update(state='ok',lastSuccess=now(),lastFailure=None,release=result['release'],fingerprint=digest);save()
                print('Publish succeeded '+result['release'],flush=True)
            delay=30
        except Exception as error:
            state.update(state='error',lastFailure={'at':now(),'message':str(error)});save();print('Publish failed: '+str(error),flush=True);delay=min(max(delay*2,30),300)
        force=wake.wait(delay);wake.clear()
if __name__=='__main__':main()
