import unittest,importlib.util,tempfile
from pathlib import Path
s=importlib.util.spec_from_file_location('deployment',Path(__file__).parents[1]/'scripts/deployment.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Deploy(unittest.TestCase):
 def test_single_does_not_publish_database_worker_or_runtime(self):
  d=m.make_compose('/test',{'mode':'single','project':'site-test','port':8080,'bind':'127.0.0.1','origin':'http://localhost:8080','admin_url':'http://localhost:8080','image':'personal-site:test'})
  self.assertEqual(set(d['services']),{'postgres','cms','publisher','runtime','nginx'})
  for name in ['postgres','publisher','runtime','cms']:self.assertNotIn('ports',d['services'][name])
 def test_split_front_contains_nginx_only(self):
  d=m.edge_compose('/test',8080,'127.0.0.1','edge-test');self.assertEqual(list(d['services']),['nginx'])
 def test_split_backend_exposes_admin_proxy_and_authenticated_bridge(self):
  d=m.make_compose('/test',{'mode':'split','project':'site-test','port':8081,'bind':'127.0.0.1','origin':'http://example.invalid:8080','admin_url':'http://localhost:8081','image':'personal-site:test','bridge_bind':'100.100.100.100','bridge_port':4322,'edge_target':'site-publisher@example.invalid'})
  self.assertIn('nginx',d['services']);self.assertNotIn('ports',d['services']['cms']);self.assertIn('ports',d['services']['nginx']);self.assertIn('ports',d['services']['runtime']);self.assertNotIn('ports',d['services']['postgres'])

 def test_nginx_has_real_line_breaks_and_no_literal_newline_escape(self):
  text=m.nginx_config("127.0.0.1:4322","a"*64);self.assertNotIn(chr(92)+"n",text);self.assertIn("location /api/ { return 404; }",text)

 def test_recommendations_reach_runtime_in_both_proxy_modes(self):
  import re
  for cms in [True,False]:
   with self.subTest(cms=cms):
    config=m.nginx_config('runtime:4322','fixture-only',cms)
    pattern=re.search(r'location ~ (\^/api/site/[^\s]+) \{',config).group(1)
    self.assertIsNotNone(re.fullmatch(pattern,'/api/site/music-recommendations'))
    self.assertIsNone(re.fullmatch(pattern,'/api/site/private-admin-action'))
