from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import install  # pyright: ignore[reportMissingImports]


class Defaults(unittest.TestCase):
    def test_no_shared_default_password(self):
        self.assertIsNone(getattr(install, 'DEFAULT_ADMIN_PASSWORD', None))
        init_script = (ROOT / 'scripts/init.ts').read_text()
        self.assertNotIn("||'admin'", init_script)
        self.assertIn('Missing administrator credentials', init_script)


if __name__ == '__main__':
    unittest.main()
