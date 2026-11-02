import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
test('CMS exposes structured child menus and no device flag',()=>{const t=fs.readFileSync('apps/cms/src/globals/SiteSettings.ts','utf8');assert.match(t,/name: 'children'/);assert.ok(!t.includes("name: 'devices'"));assert.match(t,/relationTo: 'categories'/);});
test('approved guestbook projection never includes full visitor IP',()=>{const t=fs.readFileSync('apps/cms/src/endpoints/guestbook.ts','utf8');assert.ok(!t.includes('ip: doc.ip'));assert.ok(!t.includes('ip: true, createdAt'));});
