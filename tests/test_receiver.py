import unittest,tempfile,tarfile,io,hashlib,importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location('receiver',Path(__file__).parents[1]/'services/publisher/receiver.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
def archive(files):
 out=io.BytesIO()
 with tarfile.open(fileobj=out,mode='w:gz') as tar:
  for name,content in files.items():
   b=content.encode();i=tarfile.TarInfo(name);i.size=len(b);tar.addfile(i,io.BytesIO(b))
 return out.getvalue()
class Releases(unittest.TestCase):
 def test_publish_rejects_traversal_without_replacing_current(self):
  with tempfile.TemporaryDirectory() as root:
   r=Path(root);b=archive({'index.html':'old'});mod.publish(r,io.BytesIO(b),hashlib.sha256(b).hexdigest());bad=archive({'../escape':'bad','index.html':'new'})
   with self.assertRaises(ValueError):mod.publish(r,io.BytesIO(bad),hashlib.sha256(bad).hexdigest())
   self.assertEqual((r/'current/index.html').read_text(),'old');self.assertFalse((r.parent/'escape').exists())
 def test_atomic_publish_and_rollback_preserve_both_versions(self):
  with tempfile.TemporaryDirectory() as root:
   r=Path(root)
   for text in ['first','second']:
    b=archive({'index.html':text});mod.publish(r,io.BytesIO(b),hashlib.sha256(b).hexdigest())
   self.assertEqual((r/'current/index.html').read_text(),'second');mod.rollback(r);self.assertEqual((r/'current/index.html').read_text(),'first')
 def test_wrong_digest_cannot_publish(self):
  with tempfile.TemporaryDirectory() as root:
   with self.assertRaises(ValueError):mod.publish(Path(root),io.BytesIO(archive({'index.html':'x'})),'0'*64)
