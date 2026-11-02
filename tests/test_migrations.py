import unittest,sys,importlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
class MigrationTests(unittest.TestCase):
 def test_legacy_schema_requires_all_baseline_columns(self):
  try:module=importlib.import_module('migrations')
  except ModuleNotFoundError:module=None
  self.assertIsNotNone(module,'Upgrade needs a safe baseline adoption planner')
  expected={'users.id','users.email','guestbook.id'}
  self.assertFalse(module.needs_baseline(expected,set(),[], 'baseline'))
  self.assertTrue(module.needs_baseline(expected,expected,[], 'baseline'))
  self.assertFalse(module.needs_baseline(expected,expected,['baseline'],'baseline'))
  with self.assertRaisesRegex(RuntimeError,'missing'):module.needs_baseline(expected,{'users.id','users.email'},[],'baseline')
if __name__=='__main__':unittest.main()
