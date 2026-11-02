import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createRuntime} from './server.mjs'
test('music requests CMS order, never default creation order', async () => {
 const urls=[]
 const upstream=createServer((req,res)=>{urls.push(req.url);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.url.startsWith('/api/globals/')?{features:{music:true}}:{docs:[],hasNextPage:false}))})
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r))
 const runtime=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`,cacheMs:0})
 await new Promise(r=>runtime.listen(0,'127.0.0.1',r))
 try {await fetch(`http://127.0.0.1:${runtime.address().port}/api/site/music`);assert.equal(new URL(urls.find(u=>u.startsWith('/api/music?')),'http://test').searchParams.get('sort'),'order')}
 finally {runtime.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>runtime.close(r)),new Promise(r=>upstream.close(r))])}
})
test('music album is projected as a string or explicit null without leaking private fields', async () => {
 const upstream=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.url.startsWith('/api/globals/')?{features:{music:true}}:{docs:[{id:1,title:'A',artist:'Artist',album:'Release',enabled:true,secret:'private'},{id:2,title:'B',artist:'Unknown',enabled:true}],hasNextPage:false}))})
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r))
 const runtime=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`,cacheMs:0})
 await new Promise(r=>runtime.listen(0,'127.0.0.1',r))
 try {const {tracks}=await (await fetch(`http://127.0.0.1:${runtime.address().port}/api/site/music`)).json();assert.equal(tracks[0].album,'Release');assert.equal(tracks[1].album,null);assert.equal('secret' in tracks[0],false)}
 finally {runtime.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>runtime.close(r)),new Promise(r=>upstream.close(r))])}
})
