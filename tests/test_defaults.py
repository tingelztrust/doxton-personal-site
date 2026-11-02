import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import install
class Defaults(unittest.TestCase):
 def test_open_source_bootstrap_defaults(self):
  self.assertEqual(getattr(install,'DEFAULT_ADMIN_EMAIL',None),'admin@example.com','Default administrator email must match the public template')
  self.assertEqual(getattr(install,'DEFAULT_ADMIN_PASSWORD',None),'admin')
if __name__=='__main__':unittest.main()
