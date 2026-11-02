import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createRuntime} from './server.mjs'

test('large FLAC streams immediately and continues beyond JSON request timeout', async () => {
  const size=16*1024*1024, chunk=Buffer.alloc(64*1024, 0x46)
  const upstream=createServer(async(req,res)=>{
    if(!req.url.startsWith('/api/media/file/')) {
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(req.url.startsWith('/api/globals/')?{features:{music:true}}:{docs:[{filename:'large.flac',visibility:'public'}]}))
    }
    res.setHeader('Content-Type','audio/flac');res.setHeader('Content-Length',size)
    res.write(chunk)
    await new Promise(resolve=>setTimeout(resolve,5300))
    if(!res.destroyed)res.end(Buffer.alloc(size-chunk.length,0x46))
  })
  await new Promise(r=>upstream.listen(0,'127.0.0.1',r))
  const runtime=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`})
  await new Promise(r=>runtime.listen(0,'127.0.0.1',r))
  try {
    const started=Date.now(),response=await fetch(`http://127.0.0.1:${runtime.address().port}/api/site/media/large.flac`)
    assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/flac')
    const reader=response.body.getReader(),first=await reader.read()
    assert.ok(first.value.length>0);assert.ok(Date.now()-started<3000,'first bytes arrive before upstream finishes')
    let received=first.value.length
    for(;;){const {done,value}=await reader.read();if(done)break;received+=value.length}
    assert.equal(received,size)
  } finally {runtime.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>runtime.close(r)),new Promise(r=>upstream.close(r))])}
})

for (const [filename,mime,expectedType] of [['song.m4a','audio/x-m4a','audio/mp4'],['song.flac','audio/flac','audio/flac']]) test(`${filename}: GET, HEAD, start/middle/open/suffix ranges and 416`, async () => {
  const bytes = Buffer.from('0123456789')
  const seen = []
  const upstream = createServer((req,res) => {
    if(req.url.startsWith('/api/media/file/')) {
      seen.push({method:req.method,range:req.headers.range})
      if(req.method==='HEAD') {res.statusCode=404;return res.end()}
      res.setHeader('Content-Type',mime);res.setHeader('Accept-Ranges','bytes')
      if(req.headers.range==='bytes=99-') {res.statusCode=416;res.setHeader('Content-Range','bytes */10');return res.end()}
      const spans={'bytes=-4':[6,9],'bytes=0-3':[0,3],'bytes=3-6':[3,6],'bytes=7-':[7,9]}
      const span=spans[req.headers.range];res.statusCode=span?206:200
      if(span)res.setHeader('Content-Range',`bytes ${span[0]}-${span[1]}/10`)
      const body=span?bytes.subarray(span[0],span[1]+1):bytes
      res.setHeader('Content-Length',body.length)
      return res.end(body)
    }
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(req.url.startsWith('/api/globals/')?{features:{music:true}}:{docs:[{filename,visibility:'public'}]}))
  })
  await new Promise(r=>upstream.listen(0,'127.0.0.1',r))
  const runtime=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`,cacheMs:0})
  await new Promise(r=>runtime.listen(0,'127.0.0.1',r))
  const url=`http://127.0.0.1:${runtime.address().port}/api/site/media/${filename}`
  try {
    const suffix=await fetch(url,{headers:{Range:'bytes=-4'}})
    assert.equal(suffix.status,206)
    assert.equal(suffix.headers.get('content-range'),'bytes 6-9/10')
    assert.equal(suffix.headers.get('content-type'),expectedType)
    assert.equal(await suffix.text(),'6789')
    const head=await fetch(url,{method:'HEAD'})
    assert.equal(head.status,200);assert.equal(await head.text(),'')
    assert.equal(seen.at(-2).method,'HEAD');assert.equal(seen.at(-1).method,'GET')
    assert.equal(head.headers.get('content-length'),'10');assert.equal(head.headers.get('content-type'),expectedType)
    const full=await fetch(url);assert.equal(full.status,200);assert.equal(await full.text(),'0123456789')
    for(const [range,expected,contentRange] of [['bytes=0-3','0123','bytes 0-3/10'],['bytes=3-6','3456','bytes 3-6/10'],['bytes=7-','789','bytes 7-9/10']]) {
      const response=await fetch(url,{headers:{Range:range}})
      assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),contentRange);assert.equal(await response.text(),expected)
    }
    const invalid=await fetch(url,{headers:{Range:'bytes=99-'}})
    assert.equal(invalid.status,416);assert.equal(invalid.headers.get('content-range'),'bytes */10')
  } finally { runtime.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>runtime.close(r)),new Promise(r=>upstream.close(r))]) }
})
