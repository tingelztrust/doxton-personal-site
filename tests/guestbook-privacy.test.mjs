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
