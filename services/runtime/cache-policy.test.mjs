import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRuntime} from './server.mjs';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('static HTML has short shared TTL, hashed assets are immutable, errors and methods never cache',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'site-cache-'));
 await mkdir(path.join(root,'_astro'));
 await writeFile(path.join(root,'index.html'),'<h1>public page</h1>');
 await writeFile(path.join(root,'_astro/app.a1b2c3d4.js'),'console.log(1)');
 const server=createRuntime({dist:root,geoLookup:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  const page=await fetch(base);await page.text();assert.equal(page.status,200);
  assert.equal(page.headers.get('cache-control'),'public, max-age=0, s-maxage=60');
  const asset=await fetch(base+'/_astro/app.a1b2c3d4.js');await asset.text();
  assert.equal(asset.headers.get('cache-control'),'public, max-age=31536000, immutable');
  const head=await fetch(base,{method:'HEAD'});assert.equal(await head.text(),'');
  assert.equal(head.headers.get('content-length'),String(Buffer.byteLength('<h1>public page</h1>')));
  for(const [url,options,status] of [['/missing.png',{},404],['/',{method:'POST'},405]]){
   const r=await fetch(base+url,options);await r.text();assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');
  }
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});}
});

test('only anonymously public media is CDN-cacheable, with length and validators intact',async()=>{
 const upstream=createServer((req,res)=>{
  if(req.url.startsWith('/api/media/file/')){
   res.setHeader('Content-Type','audio/mpeg');res.setHeader('Content-Length','4');
   res.setHeader('Accept-Ranges','bytes');res.setHeader('ETag','"fixture-content"');
   res.setHeader('Last-Modified','Mon, 26 Oct 2026 00:00:00 GMT');return res.end('song');
  }
  res.setHeader('Content-Type','application/json');
  const docs=req.url.includes('private.mp3')?[]:[{filename:'public.mp3',visibility:'public'}];
  res.end(JSON.stringify(req.url.startsWith('/api/globals/')?{features:{music:true}}:{docs}));
 });
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
 const server=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`,geoLookup:null});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  const response=await fetch(base+'/api/site/media/public.mp3');
  assert.equal(await response.text(),'song');assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/^public, max-age=300, s-maxage=86400$/);
  assert.equal(response.headers.get('etag'),'"fixture-content"');
  assert.equal(response.headers.get('last-modified'),'Mon, 26 Oct 2026 00:00:00 GMT');
  assert.equal(response.headers.get('content-length'),'4');assert.equal(response.headers.get('accept-ranges'),'bytes');
  for(const path of ['/api/site/media/private.mp3','/api/site/config','/api/site/visitor']){
   const r=await fetch(base+path);await r.text();assert.equal(r.headers.get('cache-control'),'no-store',path);
  }
 }finally{server.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>server.close(r)),new Promise(r=>upstream.close(r))]);}
});
