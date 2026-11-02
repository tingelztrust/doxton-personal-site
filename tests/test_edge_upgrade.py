import argparse,importlib.util,json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import install as installer
class EdgeUpgrade(unittest.TestCase):
 def test_existing_split_install_resynchronizes_edge_configuration(self):
  class EndBeforeDatabase(Exception):pass
  source=installer.ROOT
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);state=root/'.site';state.mkdir()
   config={'mode':'split','project':'site-fixture','origin':'http://edge.invalid:8080','admin_url':'http://backend.invalid:8081','port':8081,'bind':'127.0.0.1','image':'old-fixture','bridge_bind':'100.100.100.100','bridge_port':4322,'edge_target':'ps-site-fixture@edge.invalid','edge_admin':'root@edge.invalid','edge_port':8080,'edge_bind':'127.0.0.1'}
   (state/'settings.json').write_text(json.dumps(config));(state/'secrets.env').write_text('BRIDGE_KEY=test-fixture-only\n');(state/'edge_key.pub').write_text('ssh-ed25519 AAAA test-fixture\n')
   for relative in ['services/publisher/receiver.py','scripts/deployment.py','scripts/edge_bootstrap.py']:
    target=root/relative;target.parent.mkdir(parents=True,exist_ok=True);target.write_text((source/relative).read_text())
   with patch.object(installer,'ROOT',root),patch.object(installer,'run') as run,patch.object(installer,'compose',side_effect=EndBeforeDatabase),patch.object(installer.subprocess,'run') as process:
    process.return_value.returncode=0
    with self.assertRaises(EndBeforeDatabase):installer.install(argparse.Namespace(rebuild=False))
    ssh=[call for call in run.call_args_list if call.args[0][0]=='ssh']
    self.assertTrue(ssh,'Existing split upgrade never contacted the edge')
    sent=[json.loads(call.kwargs['input']) for call in ssh if 'input' in call.kwargs]
    self.assertEqual(len(sent),1);self.assertIn('music-recommendations',sent[0]['deployment']);self.assertEqual(sent[0]['bridge_key'],'test-fixture-only')
 def test_edge_bootstrap_validates_and_reloads_bind_mounted_configuration(self):
  import ast
  tree=ast.parse((installer.ROOT/'scripts/edge_bootstrap.py').read_text());commands=[]
  for node in ast.walk(tree):
   if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute) and node.func.attr=='run' and node.args and isinstance(node.args[0],ast.List):
    commands.append([x.value for x in node.args[0].elts if isinstance(x,ast.Constant) and isinstance(x.value,str)])
  self.assertTrue(any(cmd[-5:]==['exec','-T','nginx','nginx','-t'] for cmd in commands))
  self.assertTrue(any(cmd[-6:]==['exec','-T','nginx','nginx','-s','reload'] for cmd in commands))
