# Passwords travel via an inherited pipe, never argv/env or saved settings.
import contextlib,getpass,json,os,re,shlex,shutil,subprocess,tempfile
from pathlib import Path
@contextlib.contextmanager
def password_channel(secret):
    if '\n' in secret or '\r' in secret or '\x00' in secret or len(secret.encode())>1024:raise ValueError('密码须为不超过1024字节、无换行或NUL的单行文本')
    read,write=os.pipe()
    try:
        with os.fdopen(write,'wb') as stream:stream.write((secret+'\n').encode())
        yield read
    finally:os.close(read)
def password_command(fd,command):return ['sshpass','-d',str(fd),*command]
def ensure_sshpass():
    if shutil.which('sshpass'):return
    home=Path.home()/'.local';(home/'bin').mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='personal-site-sshpass-',dir=home) as tmp:
        subprocess.run(['apt-get','download','sshpass'],cwd=tmp,check=True)
        packages=list(Path(tmp).glob('sshpass_*.deb'))
        if len(packages)!=1:raise RuntimeError('无法下载 SSH 密码工具')
        subprocess.run(['dpkg-deb','-x',str(packages[0]),str(Path(tmp)/'root')],check=True)
        shutil.copy2(Path(tmp)/'root/usr/bin/sshpass',home/'bin/sshpass')
    os.environ['PATH']=str(home/'bin')+os.pathsep+os.environ.get('PATH','')
class RemoteAdmin:
    def __init__(self,state,target,port=22):
        self.state=Path(state);self.target=target;self.password=None
        if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*',target):raise ValueError('前台 SSH 地址必须是账号@IP或主机名')
        self.control_dir=None
        self.options=['ssh','-p',str(port),'-o','ConnectTimeout=12','-o','NumberOfPasswordPrompts=1','-o','StrictHostKeyChecking=accept-new','-o','UserKnownHostsFile='+str(self.state/'edge_known_hosts')]
        if (self.state/'admin_key').exists():self.options+=['-i',str(self.state/'admin_key')]
    def connect(self):
        if self.control_dir is None:
            # Unix sockets have a byte limit, including OpenSSH's temporary suffix.
            # A ZIP can be extracted many folders deep or under a Unicode path.
            base=tempfile.gettempdir()
            if len(os.fsencode(base))>65:base='/tmp'
            self.control_dir=Path(tempfile.mkdtemp(prefix='ps-ssh-',dir=base))
            self.options+=['-o','ControlMaster=auto','-o','ControlPersist=60','-o','ControlPath='+str(self.control_dir/'s')]
        probe=subprocess.run([*self.options,'-o','BatchMode=yes',self.target,'true'],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
        if probe.returncode==0:return
        if 'Permission denied' not in probe.stderr:raise RuntimeError('前台连接失败（非密码错误）：'+probe.stderr.strip())
        self.password=getpass.getpass('前台 SSH 密码（不回显、不保存）：')
        if not self.password:raise RuntimeError('没有可用密钥且未输入 SSH 密码')
        ensure_sshpass()
        with password_channel(self.password) as fd:
            result=subprocess.run(password_command(fd,[*self.options,'-o','PubkeyAuthentication=no',self.target,'true']),pass_fds=(fd,))
        if result.returncode:raise RuntimeError('前台 SSH 认证失败；已停止，不重试密码。请确认账号、密码和服务器是否允许密码登录。')
    def run_privileged(self,code,payload,ensure=''):
        command='export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\nset -eu\n'+ensure+'\nexec python3 -c '+shlex.quote(code)
        data=json.dumps(payload).encode()
        prefix='export PS_ADMIN_SOURCE="${SSH_CONNECTION%% *}"\n'
        if not self.target.startswith('root@'):
            probe=subprocess.run([*self.options,self.target,'sudo -n true'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            if probe.returncode:
                password=self.password if self.password is not None else getpass.getpass('前台 sudo 密码（不回显、不保存）：')
                if '\n' in password or '\r' in password:raise ValueError('密码不可包含换行')
                wrapper=r"""set +x
set -eu
umask 077
mkdir -p "$HOME/.cache"
tmp=$(mktemp -d "$HOME/.cache/personal-site-sudo.XXXXXX")
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
IFS= read -r sudo_password
printf '%s' "$sudo_password" > "$tmp/password"
unset sudo_password
printf '#!/bin/sh\n[ ! -e "%s/used" ] || exit 1\n: > "%s/used"\ncat "%s/password"\n' "$tmp" "$tmp" "$tmp" > "$tmp/askpass"
chmod 700 "$tmp/askpass"
SUDO_ASKPASS="$tmp/askpass" sudo -A env PS_ADMIN_SOURCE="${SSH_CONNECTION%% *}" sh -c """+shlex.quote(command)
                command=wrapper;data=(password+'\n').encode()+data
            else:command='sudo -n env PS_ADMIN_SOURCE="${SSH_CONNECTION%% *}" sh -c '+shlex.quote(command)
        result=subprocess.run([*self.options,self.target,'sh -c '+shlex.quote(prefix+command)],input=data)
        if result.returncode:raise RuntimeError('前台自动安装失败（SSH 登录已通过）；请检查上方依赖/权限/端口错误。没有保存 SSH/sudo 密码。')
    def close(self):
        self.password=None
        if self.control_dir is not None:
            try:subprocess.run([*self.options,'-O','exit',self.target],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            finally:
                shutil.rmtree(self.control_dir)
                self.control_dir=None
                del self.options[-6:]
