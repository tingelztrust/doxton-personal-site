import test from 'node:test';import assert from 'node:assert/strict';import {proxyIdentity} from '../services/runtime/proxy.mjs';
const req=(headers={},ip='192.0.2.1')=>({headers,socket:{remoteAddress:ip}});
test('untrusted X-Real-IP does not replace connection identity',()=>{assert.equal(proxyIdentity(req({'x-real-ip':'8.8.8.8'}),[],null).ip,'192.0.2.1')});
test('bridge token is mandatory when configured',()=>{assert.throws(()=>proxyIdentity(req(),[],'correct-test-token'),{status:403});assert.throws(()=>proxyIdentity(req({'x-site-bridge-key':'wrong'}),[],'correct-test-token'),{status:403})});
test('authenticated bridge only accepts one syntactically valid IP',()=>{assert.equal(proxyIdentity(req({'x-site-bridge-key':'correct-test-token','x-real-ip':'8.8.8.8'}),[],'correct-test-token').ip,'8.8.8.8');assert.equal(proxyIdentity(req({'x-site-bridge-key':'correct-test-token','x-real-ip':'8.8.8.8, 1.1.1.1'}),[],'correct-test-token').ip,'192.0.2.1')});
