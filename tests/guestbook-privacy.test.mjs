import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import {refreshGuestbook} from '../apps/web/src/lib/guestbook-client.mjs'
test('public guestbook renders coarse location, never an upstream IP field',async()=>{
 const w=new Window();w.document.body.innerHTML='<div data-guestbook-list></div>'
 try {
  await refreshGuestbook(w.document,async()=>new Response(JSON.stringify({docs:[{name:'test',message:'fixture',ip:'192.0.2.44',place:'辽宁',createdAt:'2026-01-01T00:00:00Z'}]})))
  const text=w.document.body.textContent
  assert.ok(text.includes('辽宁'))
  assert.ok(!text.includes('192.0.2.44'),'Full IP must not be rendered even if an upstream adds it')
 }finally{await w.happyDOM.close()}
})

test('curated section separates featured messages and preserves pinned order without exposing IP',async()=>{const w=new Window({url:'http://localhost/'});w.document.body.innerHTML='<div data-guestbook-list="featured"></div><div data-guestbook-list="recent"></div>';try{await refreshGuestbook(w.document,async()=>({ok:true,json:async()=>({docs:[{id:1,name:'普通',message:'普通留言',createdAt:'2026-01-03'},{id:2,name:'精选',message:'精选留言',featured:true,createdAt:'2026-01-02',ip:'private-ip'},{id:3,name:'置顶',message:'置顶留言',pinned:true,createdAt:'2026-01-01'}]})}));const curated=w.document.querySelector('[data-guestbook-list=featured]'),recent=w.document.querySelector('[data-guestbook-list=recent]');assert.match(curated.textContent,/置顶留言/);assert.ok(!curated.textContent.includes('普通留言'),'Curated section must not repeat ordinary messages');assert.equal(curated.querySelectorAll('article').length,2);assert.match(curated.querySelector('article').textContent,/置顶留言/);assert.equal(recent.querySelectorAll('article').length,1);assert.ok(!w.document.body.textContent.includes('private-ip'))}finally{await w.happyDOM.close()}})
