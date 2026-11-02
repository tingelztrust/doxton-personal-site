import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from deployment import nginx_config
class ProxyDNS(unittest.TestCase):
 def test_container_recreation_does_not_pin_stale_ip(self):
  config=nginx_config('runtime:4322','test-only-not-a-live-secret',True)
  self.assertIn('resolver 127.0.0.11',config)
  self.assertIn('proxy_pass http://$site_backend',config)
  self.assertIn('proxy_pass http://$cms_backend',config)
if __name__=='__main__':unittest.main()
