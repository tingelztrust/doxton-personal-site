import argparse
import contextlib
import io
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import install   # pyright: ignore[reportMissingImports]
import remote_auth  # pyright: ignore[reportMissingImports]
import wizard    # pyright: ignore[reportMissingImports]


class GuidedInstall(unittest.TestCase):
    def args(self, **overrides):
        defaults = dict(mode=None, edge=None, url=None, port=None, admin_host=None,
                        bind=None, edge_bind=None, bridge_host=None, bridge_port=4322,
                        project=None, email=None, prompt_password=False, rebuild=False)
        return argparse.Namespace(**(defaults | overrides))

    def test_single_guide_repairs_invalid_input_and_does_not_bind_all_interfaces(self):
        answers = iter(['oops', '', '', '8x', '', 'not-email', 'me@example.net'])
        with patch.object(wizard, 'local_ip', return_value='192.168.5.10'), contextlib.redirect_stdout(io.StringIO()):
            args = wizard.complete_inputs(self.args(), ask=lambda _: next(answers), guided=True)
        self.assertEqual(args.mode, 'single')
        self.assertEqual(args.bind, '192.168.5.10')
        self.assertEqual(args.url, 'http://192.168.5.10:8080')
        self.assertEqual(args.email, 'me@example.net')

    def test_guide_does_not_offer_public_ip_as_default(self):
        with patch.object(wizard, 'local_ip', return_value='8.8.8.8'), contextlib.redirect_stdout(io.StringIO()):
            args = wizard.complete_inputs(self.args(), ask=lambda _: '', guided=True)
        self.assertEqual(args.url, 'http://127.0.0.1:8080')
        self.assertEqual(args.bind, '127.0.0.1')

    def test_split_defaults_bind_to_two_private_addresses(self):
        args = self.args(mode='split', edge='ops@100.100.100.20')
        with contextlib.redirect_stdout(io.StringIO()):
            wizard.complete_inputs(args, ask=lambda _: '', route_for=lambda _: '100.100.100.10', guided=True)
        self.assertEqual((args.bind, args.edge_bind, args.url),
                         ('100.100.100.10', '100.100.100.20', 'http://100.100.100.20:8080'))

    def test_cancelling_plan_leaves_no_state_and_never_sets_up_host(self):
        args = self.args(mode='single', url='http://127.0.0.1:18080')
        with tempfile.TemporaryDirectory() as tmp, patch.object(install, 'ROOT', Path(tmp)), \
                patch.object(install, 'ensure_host') as prepare, contextlib.redirect_stdout(io.StringIO()) as output:
            install.install(args, guided=True, ask=lambda _: '')
            self.assertFalse((Path(tmp) / '.site').exists())
            prepare.assert_not_called()
        self.assertIn('127.0.0.1:18080', output.getvalue())
        self.assertIn('已取消', output.getvalue())

    def test_new_admin_password_is_unique_and_never_written_to_console(self):
        passwords = []
        for port in (18081, 18082):
            args = self.args(mode='single', url=f'http://127.0.0.1:{port}', email='me@example.net')
            with tempfile.TemporaryDirectory() as tmp, patch.object(install, 'ROOT', Path(tmp)), \
                    patch.object(install, 'ensure_host'), patch.object(install, 'preflight_new'), \
                    patch.object(install, 'compose', side_effect=RuntimeError('stop after state setup')), \
                    patch.object(install.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0)), \
                    patch.object(install.os, 'chown'), \
                    contextlib.redirect_stdout(io.StringIO()) as output:
                with self.assertRaisesRegex(RuntimeError, 'stop after state setup'):
                    install.install(args)
                access = Path(tmp) / '.site/access.txt'
                password = next(line.removeprefix('初始密码：') for line in access.read_text().splitlines()
                                if line.startswith('初始密码：'))
                self.assertGreaterEqual(len(password), 24)
                self.assertNotIn(password, output.getvalue())
                self.assertEqual(access.stat().st_mode & 0o777, 0o600)
                passwords.append(password)
        self.assertNotEqual(*passwords)

    def test_noninteractive_missing_split_host_fails_without_prompting(self):
        with self.assertRaisesRegex(ValueError, '--edge'):
            wizard.complete_inputs(self.args(mode='split'), ask=None)

    def test_content_port_conflict_is_reported_before_state_write(self):
        with socket.socket() as server:
            server.bind(('127.0.0.1', 0))
            server.listen()
            port = server.getsockname()[1]
            with patch.object(install.subprocess, 'check_output', return_value=''):
                with self.assertRaisesRegex(ValueError, '端口.*'+str(port)):
                    install.preflight_new(dict(project='isolated-test', mode='single', bind='127.0.0.1', port=port))

    def test_split_control_socket_stays_short_even_in_nested_zip_folder(self):
        with tempfile.TemporaryDirectory() as root, patch.object(remote_auth.subprocess, 'run') as ssh:
            state = Path(root) / ('personal-site-from-download-' * 6) / '.site'
            state.mkdir(parents=True)
            remote = remote_auth.RemoteAdmin(state, 'owner@example.net')
            ssh.return_value.returncode = 0
            try:
                remote.connect()
                option = next(arg for arg in ssh.call_args.args[0] if arg.startswith('ControlPath='))
                control = Path(option.split('=', 1)[1])
                self.assertLess(len(bytes(control)), 90)  # allow for OpenSSH's temporary suffix
                self.assertEqual(control.parent.stat().st_mode & 0o777, 0o700)
            finally:
                remote.close()
            self.assertFalse(control.parent.exists())

    def test_explicit_noninteractive_port_must_match_the_single_site_url(self):
        args = self.args(mode='single', url='http://127.0.0.1:8080', port=8081)
        with self.assertRaisesRegex(ValueError, '--port'):
            install.new_settings(args)

    def test_login_reads_local_credentials_without_docker(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copyfile(Path(__file__).resolve().parents[1] / 'site', root / 'site')
            (root / '.site').mkdir()
            access = '后台：http://127.0.0.1:8080/admin\n邮箱：owner@example.net\n初始密码：only-a-test-fixture\n'
            (root / '.site/access.txt').write_text(access)
            result = subprocess.run([sys.executable, root / 'site', 'login'], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, access)

if __name__ == '__main__':
    unittest.main()
