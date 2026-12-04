import importlib
import sys
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path
from datetime import datetime, timezone
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))


def domain_code():
    return importlib.import_module('public_dns')


class PublicDomain(unittest.TestCase):
    def test_domain_must_be_exact_and_ipv4_public(self):
        m = domain_code()
        self.assertEqual(m.domain_name('BLOG.Example.NET.'), 'blog.example.net')
        for invalid in ('https://example.net', '*.example.net', 'a.com:80', 'foo', '192.168.1.1', 'a.net\nroot /'):
            with self.assertRaises(ValueError):
                m.domain_name(invalid)
        with self.assertRaises(ValueError):
            m.public_ipv4('100.64.1.2')

    def test_records_are_create_only_and_conflicts_block(self):
        m = domain_code()
        self.assertTrue(m.needs_record([], '1.1.1.1'))
        self.assertFalse(m.needs_record([m.Record('A', '1.1.1.1'), m.Record('TXT', 'verify')], '1.1.1.1'))
        for other in (m.Record('A', '8.8.8.8'), m.Record('CNAME', 'old.example.net'), m.Record('AAAA', '2001:db8::1'),
                      m.Record('A', '1.1.1.1', direct=False)):
            with self.assertRaisesRegex(ValueError, '不会覆盖'):
                m.needs_record([other], '1.1.1.1')

    def test_dns_only_creates_when_target_is_clear_and_rechecks(self):
        m = domain_code()
        events = []
        def lookup():
            events.append('read')
            return [m.Record('A', '1.1.1.1')] if 'write' in events else []
        def write(ip):
            self.assertEqual(ip, '1.1.1.1')
            events.append('write')
        m.ensure_record(lookup, write, '1.1.1.1', sleep=lambda _: None)
        self.assertEqual(events, ['read', 'write', 'read'])
        m.ensure_record(lookup, write, '1.1.1.1', sleep=lambda _: None)
        self.assertEqual(events.count('write'), 1)

    def test_cloudflare_payload_is_dns_only(self):
        m = domain_code()
        with patch.object(m, 'exchange', side_effect=[{'result': [{'id': 'a'*32, 'name': 'example.net', 'status':'active'}], 'success': True},
                                                      {'result': [], 'result_info': {'total_pages': 1}, 'success': True},
                                                      {'result': {'id':'123'}, 'success': True}]) as req:
            read, create = m.provider('cloudflare', 'example.net', 'blog.example.net', 'fixture')
            self.assertEqual(read(), [])
            create('1.1.1.1')
        self.assertEqual(req.call_args.kwargs['data'], {'type':'A','name':'blog.example.net','content':'1.1.1.1','ttl':600,'proxied':False})

    def test_aliyun_root_rr_and_huawei_full_name_paths(self):
        m = domain_code()
        with patch.object(m, 'exchange', return_value={'RecordId': 'r1'}) as req:
            _, create = m.provider('aliyun', 'example.net', 'example.net', 'fixture-id', 'fixture-key')
            create('1.1.1.1')
        self.assertEqual(req.call_args.kwargs['query']['RR'], '@')
        self.assertEqual(req.call_args.kwargs['query']['Action'], 'AddDomainRecord')
        self.assertEqual(req.call_args.kwargs['method'], 'POST')
        with patch.object(m, 'exchange', side_effect=[{'zones':[{'id':'123456abcdef1234','name':'example.net.','status':'ACTIVE'}]}, {'id':'r1'}]) as req:
            _, create = m.provider('huaweitoken', 'example.net', 'blog.example.net', 'fixture-token')
            create('1.1.1.1')
        self.assertEqual(req.call_args.args[0], 'https://dns.cn-north-4.myhuaweicloud.com/v2/zones/123456abcdef1234/recordsets')
        self.assertEqual(req.call_args.kwargs['data']['name'], 'blog.example.net.')

    def test_signatures_match_official_sdk_test_vectors(self):
        m = domain_code()
        with patch.object(m, 'datetime') as clock, \
                patch.object(m.uuid, 'uuid4', return_value='fixture-nonce'), patch.object(m, 'exchange') as send:
            clock.now.return_value = datetime(2026,12,5,1,2,3,tzinfo=timezone.utc)
            m.aliyun_call('AddDomainRecord', {'DomainName':'example.net','RR':'@','Type':'A','Value':'1.1.1.1','TTL':600}, 'fixture-key','fixture-secret')
            self.assertEqual(send.call_args.kwargs['query']['Signature'], '5PvhAFyt7qKojLqfZky+XBy+vr8=')
        host = 'dns.cn-north-4.myhuaweicloud.com'
        url = f'https://{host}/v2/zones/123456abcdef1234/recordsets'
        headers = {'Host':host,'X-Sdk-Date':'20261205T010203Z','X-Project-Id':'fixture-project'}
        query = {'search_mode':'equal','name':'blog.example.net.','limit':100}
        a = m.huawei_signature('GET',url,query,headers,b'','fixture-key','fixture-secret')
        b = m.huawei_signature('POST',url,{},headers | {'Content-Type':'application/json'},b'{"type":"A","ttl":600}','fixture-key','fixture-secret')
        self.assertTrue(a.endswith('Signature=e3e21dab826b64b250e0a69f08eec7e1f4e1ef3d0af01310a516ac12c5c5c01c'))
        self.assertTrue(b.endswith('Signature=ec3b4247c4d9c9e5aa02deeae3a689daa5cea4291d022fc6b409a0427c7140dd'))

    def test_public_single_does_not_expose_raw_nginx_and_keeps_https_origin(self):
        install = importlib.import_module('install')
        deploy = importlib.import_module('deployment')
        c = install.new_settings(Namespace(mode='single', url=None, port=None, project=None, bind=None,
                                           public_domain='blog.example.net', public_ip='1.1.1.1'))
        self.assertEqual(c['admin_url'], 'https://blog.example.net')
        self.assertEqual(c['origin'], c['admin_url'])
        config = deploy.make_compose('/test', c)
        self.assertNotIn('ports', config['services']['nginx'])
        self.assertEqual(config['services']['tls']['ports'], ['80:80', '443:443'])
        self.assertIn('tls-data', config['volumes'])
        nginx = deploy.nginx_config('runtime:4322', 'fixture', cms=True, https=True)
        self.assertIn('X-Forwarded-Proto https;', nginx)
        self.assertIn('https://$http_host', nginx)
        self.assertNotIn('X-Forwarded-Proto $http_x_forwarded_proto', nginx)

    def test_public_split_keeps_admin_off_public_front(self):
        deploy = importlib.import_module('deployment')
        config = deploy.edge_compose('/test', 80, '0.0.0.0', 'front', domain='blog.example.net')
        self.assertNotIn('ports', config['services']['nginx'])
        self.assertIn('tls', config['services'])
        text = deploy.nginx_config('10.1.0.1:4322', 'fixture', https=True)
        self.assertIn('location /admin { return 404; }', text)
        self.assertIn('X-Forwarded-Proto https;', text)

    def test_private_restore_does_not_reuse_the_original_public_domain(self):
        restore = importlib.import_module('restore')
        old = {'mode':'split','public_domain':'blog.example.net','public_ip':'1.1.1.1','image':'personal-site:fixture'}
        args = Namespace(url='http://127.0.0.1:8082', port=8082, bind='127.0.0.1', project='site-restore')
        new = restore.isolated_settings(old, args)
        self.assertEqual(new['origin'], args.url)
        self.assertEqual(new['mode'], 'single')
        self.assertNotIn('public_domain', new)
        self.assertNotIn('public_ip', new)


if __name__ == '__main__':
    unittest.main()
