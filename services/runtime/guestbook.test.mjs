import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRuntime} from './server.mjs';

async function fixture(run, {trusted='', siteKey='', key='isolated-test-key', delay=0, geoLookup}={}) {
  const saved={...process.env};
  process.env.GUESTBOOK_INTERNAL_KEY=key;
  process.env.GUESTBOOK_SITE_KEY=siteKey;
  process.env.TRUSTED_PROXIES=trusted;
  const state={requests:[],docs:[],status:202,result:{received:true,status:'pending'}};
  const upstream=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    let data={};
    if(req.url.startsWith('/api/globals/site-settings'))data={features:{guestbook:true}};
    if(req.url==='/api/guestbook/public')data={docs:state.docs};
    if(req.url==='/api/guestbook/submit') {
      let raw='';for await(const chunk of req)raw+=chunk;
      state.requests.push({headers:req.headers,body:JSON.parse(raw)});
      if(delay)await new Promise(r=>setTimeout(r,delay));
      res.statusCode=state.status;data=state.result;
    }
    res.end(JSON.stringify(data));
  });
  await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
  const runtime=createRuntime({payload:`http://127.0.0.1:${upstream.address().port}`,geoLookup});
  await new Promise(r=>runtime.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${runtime.address().port}`;
  const post=(body={name:'读者',message:'普通留言'},headers={})=>fetch(base+'/api/site/guestbook',{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)});
  try{await run({base,post,state});}finally{
    runtime.closeAllConnections();upstream.closeAllConnections();
    await Promise.all([new Promise(r=>runtime.close(r)),new Promise(r=>upstream.close(r))]);
    for(const k of ['GUESTBOOK_INTERNAL_KEY','GUESTBOOK_SITE_KEY','TRUSTED_PROXIES'])if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];
  }
}

test('write boundary rejects wrong scheme, misleading content type and oversized input',()=>fixture(async({base,post,state})=>{
  assert.equal((await post(undefined,{Origin:base.replace('http:','https:')})).status,403);
  assert.equal((await post(undefined,{'Content-Type':'application/jsonp'})).status,415);
  assert.equal((await post('x'.repeat(17000))).status,413);
  assert.equal((await post('not-json')).status,400);
  assert.equal((await post({name:'x'.repeat(41),message:'ok'})).status,400);
  assert.equal(state.requests.length,0);
}));

test('only trusted loopback proxy supplies a single valid client IP',()=>fixture(async({post,state})=>{
  assert.equal((await post(undefined,{'X-Real-IP':'2001:db8::42','X-Forwarded-For':'1.1.1.1'})).status,202);
  assert.equal(state.requests.at(-1).headers['x-guestbook-ip'],'2001:db8::42');
  await post(undefined,{'X-Real-IP':'8.8.8.8,9.9.9.9'});
  assert.equal(state.requests.at(-1).headers['x-guestbook-ip'],'127.0.0.1');
},{trusted:'127.0.0.1'}));

test('configured challenge requires a real token; backend validates it',()=>fixture(async({post,state})=>{
  assert.equal((await post()).status,400);
  assert.equal((await post({name:'a',message:'b',token:'unconfigured'})).status,400);
  assert.equal((await post({name:'a',message:'b',token:'isolated-challenge-token'})).status,202);
  assert.equal(state.requests[0].body.token,'isolated-challenge-token');
},{siteKey:'test-site-key'}));

test('upstream rejection and approved status stay exact; local IP rate limit applies',()=>fixture(async({post,state})=>{
  for(const code of [422,429,403]){state.status=code;assert.equal((await post()).status,code);}
  state.status=202;state.result={received:true,status:'approved',secret:'hidden'};
  assert.deepEqual(await(await post()).json(),{received:true,status:'approved'});
  await post();const limited=await post();assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');
}));

test('AI submission deadline permits a response beyond the generic five seconds',()=>fixture(async({post})=>{
  const response=await post();assert.equal(response.status,202);assert.equal((await response.json()).status,'pending');
},{delay:5500}));

test('public list omits full IP and private fields and reflects immediate deletion',()=>fixture(async({base,state})=>{
  state.docs=[{id:1,name:'Reader',message:'Hello',ip:'2001:db8::1',createdAt:'2026-09-17T00:00:00.000Z',status:'approved',moderation:'secret',parent:123,place:'辽宁'}];
  const response=await fetch(base+'/api/site/guestbook');
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual((await response.json()).docs,[{id:1,name:'Reader',message:'Hello',createdAt:'2026-09-17T00:00:00.000Z',place:'辽宁'}]);
  state.docs=[];
  assert.deepEqual((await(await fetch(base+'/api/site/guestbook')).json()).docs,[]);
},{geoLookup:ip=>ip==='2001:db8::1'?{country:{iso_code:'CN'},subdivisions:[{iso_code:'LN'}],city:{names:{'zh-CN':'沈阳'}}}:null}));

test('public guestbook exposes server-stored geography without original IP',()=>fixture(async({base,state})=>{
  state.docs=[
    {id:1,name:'A',message:'1',ip:'219.148.0.1',place:'辽宁',createdAt:'2026-09-18T09:59:40.000Z'},
    {id:2,name:'B',message:'2',ip:'8.8.8.8',place:'美国',createdAt:'2026-09-18T09:59:40.000Z'},
    {id:3,name:'C',message:'3',ip:'203.113.0.1',place:'中国台湾',createdAt:'2026-09-18T09:59:40.000Z'},
    {id:4,name:'D',message:'4',ip:'127.0.0.1',place:'内网',createdAt:'2026-09-18T09:59:40.000Z'}
  ];
  const docs=(await(await fetch(base+'/api/site/guestbook')).json()).docs;
  assert.deepEqual(docs.map(d=>[d.ip,d.place]),[
    [undefined,'辽宁'],
    [undefined,'美国'],
    [undefined,'中国台湾'],
    [undefined,'内网']
  ]);
  assert.equal(docs[0].status,undefined);
},{geoLookup:ip=>{
  if(ip==='219.148.0.1')return {country:{iso_code:'CN'},subdivisions:[{iso_code:'LN'}],city:{names:{'zh-CN':'沈阳'}}};
  if(ip==='8.8.8.8')return {country:{iso_code:'US'}};
  if(ip==='203.113.0.1')return {country:{iso_code:'TW'}};
  return null;
}}));

test('configured entry accepts no Turnstile and sends only trusted contract fields',()=>fixture(async({base,post,state})=>{
  const config=await(await fetch(base+'/api/site/config')).json();
  assert.deepEqual(config.guestbook,{ready:true,siteKey:null});
  const response=await post({name:'读者',message:'普通留言',status:'approved',ip:'1.1.1.1',moderation:{approved:true}}, {'X-Real-IP':'8.8.8.8','X-Forwarded-For':'9.9.9.9','X-Guestbook-Key':'attacker','X-Guestbook-IP':'1.1.1.1'});
  assert.equal(response.status,202);
  assert.deepEqual(await response.json(),{received:true,status:'pending'});
  assert.deepEqual(state.requests[0].body,{name:'读者',message:'普通留言'});
  assert.equal(state.requests[0].headers['x-guestbook-key'],'isolated-test-key');
  assert.equal(state.requests[0].headers['x-guestbook-ip'],'127.0.0.1');
}));
