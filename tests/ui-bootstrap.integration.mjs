import assert from 'node:assert/strict'
import { Window } from 'happy-dom'
const w=new Window({url:'http://localhost:8080/'})
Object.assign(globalThis,{window:w,document:w.document,matchMedia:()=>({matches:false}),HTMLElement:w.HTMLElement})
globalThis.fetch=async()=>new Response('[]',{headers:{'Content-Type':'application/json'}})
w.document.body.innerHTML='<div data-search-overlay><input data-search-input><div data-search-results></div></div>'
w.document.body.dataset.typewriter='false'
w.document.body.dataset.poem='false'
w.document.body.dataset.visitorInfo='false'
let boot
const listen=w.document.addEventListener.bind(w.document)
w.document.addEventListener=(name,fn,...args)=>{if(name==='astro:page-load')boot=fn;return listen(name,fn,...args)}
await import('../apps/web/src/scripts/ui.ts')
assert.equal(typeof boot,'function','Astro page-load initializer must register')
assert.doesNotThrow(()=>boot(),'Every default page must initialize without referencing removed decoration code')
await new Promise(r=>setTimeout(r,0))
w.document.dispatchEvent(new w.Event('astro:before-swap'))
await w.happyDOM.close()
console.log('PASS: real UI bootstrap completes after removed decorative modules')
