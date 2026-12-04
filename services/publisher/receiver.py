"""Restricted, atomic static-site receiver. No shell commands from upload data."""
import fcntl, hashlib, io, json, os, re, shutil, sys, tarfile, tempfile, time
from pathlib import Path
MAX_ARCHIVE=512*1024*1024
MAX_EXPANDED=1024*1024*1024

def lock(root):
    root.mkdir(parents=True,exist_ok=True)
    handle=(root/'.publish.lock').open('a')
    fcntl.flock(handle,fcntl.LOCK_EX)
    return handle

def replace_link(root,name,target):
    tmp=root/(name+'.new')
    tmp.unlink(missing_ok=True)
    tmp.symlink_to(target)
    os.replace(tmp,root/name)

def publish(root,source,digest):
    root=Path(root)
    if not re.fullmatch(r'[a-f0-9]{64}',digest):raise ValueError('Invalid digest')
    with lock(root):
        releases=root/'releases';releases.mkdir(exist_ok=True)
        # Nginx runs as a different user from the restricted SSH publisher.
        releases.chmod(0o755)
        with tempfile.TemporaryFile() as stream:
            total=0;sha=hashlib.sha256()
            while True:
                block=source.read(1024*1024)
                if not block:break
                total+=len(block)
                if total>MAX_ARCHIVE:raise ValueError('Archive too large')
                stream.write(block);sha.update(block)
            if sha.hexdigest()!=digest:raise ValueError('Digest mismatch')
            stream.seek(0)
            stage=Path(tempfile.mkdtemp(prefix='stage-',dir=releases))
            try:
                count=0;expanded=0
                with tarfile.open(fileobj=stream,mode='r:gz') as tar:
                    for entry in tar:
                        parts=Path(entry.name).parts
                        if not parts or entry.name.startswith('/') or any(p in ('..','.') or p.startswith('.') for p in parts) or '\\' in entry.name:raise ValueError('Unsafe archive path')
                        if not entry.isfile():raise ValueError('Only regular files accepted')
                        count+=1;expanded+=entry.size
                        if count>100000 or expanded>MAX_EXPANDED:raise ValueError('Expanded site too large')
                        target=stage.joinpath(*parts);target.parent.mkdir(parents=True,exist_ok=True)
                        with tar.extractfile(entry) as content,target.open('xb') as output:shutil.copyfileobj(content,output)
                        target.chmod(0o644)
                if not (stage/'index.html').is_file():raise ValueError('Missing home page')
                for parent,dirs,_ in os.walk(stage):
                    for dirname in dirs:(Path(parent)/dirname).chmod(0o755)
                stage.chmod(0o755)
                name=f'{time.time_ns()}-{digest[:12]}'
                os.replace(stage,releases/name)
                old=os.readlink(root/'current') if (root/'current').is_symlink() else None
                if old:replace_link(root,'previous',old)
                replace_link(root,'current','releases/'+name)
                keep={os.readlink(root/x).split('/')[-1] for x in ('current','previous') if (root/x).is_symlink()}
                recent=sorted((p for p in releases.iterdir() if p.is_dir() and not p.name.startswith('stage-')),key=lambda p:p.name,reverse=True)[:5]
                keep.update(p.name for p in recent)
                for p in releases.iterdir():
                    if p.is_dir() and p.name not in keep:shutil.rmtree(p)
                return {'ok':True,'files':count,'release':name,'digest':digest}
            finally:
                if stage.exists():shutil.rmtree(stage)

def rollback(root):
    root=Path(root)
    with lock(root):
        if not (root/'previous').is_symlink():raise ValueError('No previous release')
        before=os.readlink(root/'current');older=os.readlink(root/'previous')
        if not (root/older/'index.html').is_file():raise ValueError('Previous release is incomplete')
        replace_link(root,'current',older);replace_link(root,'previous',before)
        return {'ok':True,'release':older.split('/')[-1]}

if __name__=='__main__':
    root=Path(__file__).resolve().parent/'site'
    command=os.environ.get('SSH_ORIGINAL_COMMAND','')
    try:
        if command=='rollback':result=rollback(root)
        elif re.fullmatch(r'publish [a-f0-9]{64}',command):result=publish(root,sys.stdin.buffer,command.split()[1])
        else:raise ValueError('Unsupported command')
        print(json.dumps(result))
    except Exception as error:
        print(json.dumps({'ok':False,'error':str(error)}));sys.exit(1)
