import argparse,importlib.util,sys,unittest
from pathlib import Path
SCRIPTS=Path(__file__).resolve().parents[1]/'scripts'
class OneClickWizard(unittest.TestCase):
 def test_split_asks_frontend_ip_user_and_derives_both_urls(self):
  source=SCRIPTS/'wizard.py'
  self.assertTrue(source.exists(),'Missing one-stop frontend IP/account wizard')
  spec=importlib.util.spec_from_file_location('ps_wizard',source);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  answers=iter(['2','100.100.100.20','debian']);prompts=[]
  def ask(prompt):prompts.append(prompt);return next(answers)
  args=argparse.Namespace(mode=None,edge=None,url=None,port=None,admin_host=None)
  module.complete_inputs(args,ask=ask,route_for=lambda host:'100.100.100.10')
  self.assertEqual(args.mode,'split');self.assertEqual(args.edge,'debian@100.100.100.20');self.assertEqual(args.url,'http://100.100.100.20:8080');self.assertEqual(args.admin_host,'100.100.100.10');self.assertEqual(len(prompts),3)

class OneClickTransport(unittest.TestCase):
 def test_password_is_a_private_file_descriptor_not_argv_or_environment(self):
  import os
  source=SCRIPTS/'remote_auth.py';self.assertTrue(source.exists(),'Missing safe automatic SSH password transport')
  spec=importlib.util.spec_from_file_location('ps_remote_auth',source);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  secret='unit-fixture-only-password'
  with module.password_channel(secret) as fd:
   self.assertEqual(os.read(fd,4096),(secret+'\n').encode())
   self.assertNotIn(secret,str(module.password_command(fd,['ssh','example.invalid','true'])))
  with self.assertRaises(OSError):os.fstat(fd)
class OneClickBootstrap(unittest.TestCase):
 def test_github_bootstrap_exists_and_help_needs_no_auth_or_dependencies(self):
  import subprocess
  source=SCRIPTS.parent/'bootstrap.sh';self.assertTrue(source.exists(),'Missing direct GitHub one-command bootstrap')
  result=subprocess.run(['bash',str(source),'--help'],capture_output=True,text=True)
  self.assertEqual(result.returncode,0,result.stderr);self.assertIn('GitHub',result.stdout);self.assertIn('PERSONAL_SITE_HOME',result.stdout)


class TransportFailureClassification(unittest.TestCase):
 def test_network_failure_never_asks_for_a_password(self):
  import tempfile
  from unittest.mock import patch
  source=SCRIPTS/'remote_auth.py';spec=importlib.util.spec_from_file_location('ps_remote_auth_failure',source);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  with tempfile.TemporaryDirectory() as temp:
   with patch.object(module.subprocess,'run') as run,patch.object(module.getpass,'getpass',side_effect=AssertionError('Network error was misclassified as missing password')):
    run.return_value.returncode=255;run.return_value.stderr='ssh: connect to host example.invalid port 22: No route to host'
    remote=module.RemoteAdmin(temp,'debian@example.invalid')
    try:
     with self.assertRaisesRegex(RuntimeError,'No route to host'):remote.connect()
    finally:remote.close()


class BootstrapCheckout(unittest.TestCase):
 def test_fetches_github_source_executes_installer_and_preserves_private_state(self):
  import json,os,subprocess,tempfile
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);tools=root/'bin';tools.mkdir();destination=root/'site';log=root/'calls.jsonl'
   gh=tools/'gh';gh.write_text('#!/bin/sh\nexit 0\n');gh.chmod(0o755)
   git=tools/'git';git.write_text('#!'+sys.executable+'\n'+'import json,os,sys\nfrom pathlib import Path\na=sys.argv[1:]\nwith open(os.environ[\'UNIT_LOG\'],\'a\') as f:f.write(json.dumps(a)+\'\\n\')\nif \'clone\' in a:\n p=Path(a[-1]);p.mkdir();(p/\'.git\').mkdir();(p/\'.site\').mkdir();(p/\'.site/sentinel\').write_text(\'preserve-me\');(p/\'install.sh\').write_text(\'#!/bin/sh\\nprintf "INSTALL_FORWARDED: %s\\\\n" "$*"\\n\')\nif \'get-url\' in a:print(\'https://github.com/tingelztrust/personal-site.git\')\nif \'diff\' in a and os.environ.get(\'UNIT_DIRTY\'):sys.exit(1)\n');git.chmod(0o755)
   env=dict(os.environ,HOME=str(root),PATH=str(tools)+os.pathsep+os.environ['PATH'],PERSONAL_SITE_HOME=str(destination),UNIT_LOG=str(log))
   command=['bash',str(SCRIPTS.parent/'bootstrap.sh'),'--mode','single','--url','http://example.invalid:8080']
   first=subprocess.run(command,env=env,capture_output=True,text=True);self.assertEqual(first.returncode,0,first.stderr);self.assertIn('INSTALL_FORWARDED',first.stdout)
   calls=[json.loads(line) for line in log.read_text().splitlines()];self.assertTrue(any('clone' in call and 'https://github.com/tingelztrust/personal-site.git' in call for call in calls))
   second=subprocess.run(command,env=env,capture_output=True,text=True);self.assertEqual(second.returncode,0,second.stderr);self.assertEqual((destination/'.site/sentinel').read_text(),'preserve-me')
   env['UNIT_DIRTY']='1';dirty=subprocess.run(command,env=env,capture_output=True,text=True);self.assertNotEqual(dirty.returncode,0);self.assertIn('本地修改',dirty.stdout)


class PrivilegedSystemPath(unittest.TestCase):
 def test_root_command_finds_useradd_even_when_ssh_path_excludes_sbin(self):
  import os,subprocess,tempfile
  from unittest.mock import patch
  if not Path('/usr/sbin/useradd').exists():self.skipTest('Linux shadow utilities are required')
  spec=importlib.util.spec_from_file_location('ps_remote_path',SCRIPTS/'remote_auth.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  real_run=subprocess.run
  def local_ssh(command,**kwargs):return real_run(['sh','-c',command[-1]],input=kwargs.get('input'),env=dict(os.environ,PATH='/usr/bin:/bin'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  with tempfile.TemporaryDirectory() as temp,patch.object(module.subprocess,'run',side_effect=local_ssh):
   try:module.RemoteAdmin(temp,'root@example.invalid').run_privileged("import shutil,sys;sys.exit(0 if shutil.which('useradd') else 7)",{})
   except RuntimeError as error:self.fail('Privileged installer did not normalize its system PATH: '+str(error))


class BuildDiskSafety(unittest.TestCase):
 def test_insufficient_docker_disk_space_is_rejected_before_building(self):
  from unittest.mock import patch
  sys.path.insert(0,str(SCRIPTS))
  spec=importlib.util.spec_from_file_location('ps_install_space',SCRIPTS/'install.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  self.assertTrue(hasattr(module,'ensure_build_capacity'),'Missing pre-build Docker disk guard')
  with patch.object(module.subprocess,'check_output',return_value='/var/lib/docker'),patch.object(module.shutil,'disk_usage') as usage:
   usage.return_value.free=1024**3
   with self.assertRaisesRegex(RuntimeError,'空间不足'):module.ensure_build_capacity()
   usage.return_value.free=4*1024**3;module.ensure_build_capacity()


class RepeatedCredentialSetup(unittest.TestCase):
 def test_repeated_bootstrap_replaces_existing_multivalue_local_helper(self):
  import os,shutil,subprocess,tempfile
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);destination=root/'site';tools=root/'tools';tools.mkdir();real=shutil.which('git')
   subprocess.run([real,'init','--quiet',str(destination)],check=True)
   key='credential.https://github.com.helper'
   for value in ['', '!gh auth git-credential']:subprocess.run([real,'-C',str(destination),'config','--local','--add',key,value],check=True)
   (destination/'install.sh').write_text('#!/bin/sh'+chr(10)+'exit 0'+chr(10))
   gh=tools/'gh';gh.write_text('#!/bin/sh'+chr(10)+'exit 0'+chr(10));gh.chmod(0o755)
   shim='import subprocess,sys'+chr(10)+'a=sys.argv[1:]'+chr(10)+"if 'config' in a:sys.exit(subprocess.call(["+repr(real)+",*a]))"+chr(10)+"if 'get-url' in a:print('https://github.com/tingelztrust/personal-site.git')"+chr(10)
   git=tools/'git';git.write_text('#!'+sys.executable+chr(10)+shim);git.chmod(0o755)
   env=dict(os.environ,HOME=str(root),PATH=str(tools)+os.pathsep+os.environ['PATH'],PERSONAL_SITE_HOME=str(destination))
   for attempt in range(2):
    result=subprocess.run(['bash',str(SCRIPTS.parent/'bootstrap.sh'),'--mode','single'],env=env,capture_output=True,text=True)
    self.assertEqual(result.returncode,0,result.stderr)
   values=subprocess.check_output([real,'-C',str(destination),'config','--local','--get-all',key],text=True).splitlines();self.assertEqual(values,['','!gh auth git-credential'])

if __name__=='__main__':unittest.main()
