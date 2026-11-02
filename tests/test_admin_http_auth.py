import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from deployment import nginx_config,make_compose
class HTTPAdminAuth(unittest.TestCase):
 def test_only_safe_originless_requests_get_local_origin(self):
  s=nginx_config('runtime:4322','test-only-not-a-live-secret',True)
  self.assertIn('default $http_origin;',s)
  self.assertIn('$request_method:$http_origin:$http_sec_fetch_site',s)
  self.assertIn('~^(GET|HEAD)::(same-origin|same-site|none)?$',s)
  self.assertIn('proxy_set_header Origin $cms_auth_origin;',s)
  self.assertNotIn('$cms_auth_origin',nginx_config('backend:4322','test-only-not-a-live-secret',False))
 def test_split_admin_uses_same_auth_proxy_as_single(self):
  c=dict(mode='split',image='personal-site:test',project='site-test',origin='http://edge:8080',admin_url='http://backend:8081',bind='127.0.0.1',port=8081,bridge_bind='127.0.0.1',bridge_port=4322,edge_target='user@edge')
  s=make_compose('/var/lib/private-test-state',c)['services']
  self.assertNotIn('ports',s['cms'])
  self.assertEqual(s['nginx']['ports'],['127.0.0.1:8081:80'])
  self.assertTrue(any('nginx.conf:/etc/nginx/conf.d/default.conf:ro' in x for x in s['nginx']['volumes']))
