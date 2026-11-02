import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRuntime} from './server.mjs';

// visitor-location 夹具：受控上游（settings）+ 可注入 geoLookup，与 guestbook.test.mjs 同构。
async function fixture(run,{geoLookup,settings={features:{visitorInfo:true}}}={}) {
  const upstream=createServer((req,res)=>{
    res.setHeader('Content-Type','application/json');
    let data={features:{}};
    if(req.url.startsWith('/api/globals/site-settings'))data=settings;
    res.end(JSON.stringify(data));
  });
  await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${upstream.address().port}`;
  const server=createRuntime({payload:origin,poem:origin+'/poem',cacheMs:0,geoLookup});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${server.address().port}`;
  const post=(body,headers={})=>fetch(base+'/api/site/visitor-location',{
    method:'POST',
    headers:{'Content-Type':'application/json',Origin:base,...headers},
    body:typeof body==='string'?body:JSON.stringify(body),
  });
  try{await run({base,post,server,upstream});}finally{
    server.closeAllConnections();upstream.closeAllConnections();
    await Promise.all([new Promise(r=>server.close(r)),new Promise(r=>upstream.close(r))]);
  }
}

test('visitor-location resolves a submitted public IPv6 through the existing geo voting',async()=>fixture(async({base,post})=>{
  const response=await post({ip:'2408:8411:6000:10b:64e6:76ff:fe93:f241'});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(Object.keys(data).sort(),['country','geoStatus','place']);
  assert.equal(data.place,'天津');assert.equal(data.country,'天津');assert.equal(data.geoStatus,'ok');
  const v4=await(await post({ip:'8.8.8.8'})).json();
  assert.equal(v4.place,'美国');assert.equal(v4.geoStatus,'ok');
},{
  geoLookup:ip=>ip==='2408:8411:6000:10b:64e6:76ff:fe93:f241'
    ?{country:{iso_code:'CN'},subdivisions:[{iso_code:'TJ'}]}
    :ip==='8.8.8.8'?{country:{iso_code:'US'}}:null,
}));

// 每个真实来源 POST 限流 5/min，非法请求同样计数（按连接来源，不按 ip 字段），
// 所以校验用例按 5 个一组分批进独立 fixture。
async function batch(run,bodies,{geoLookup,settings}={}){
  for(let i=0;i<bodies.length;i+=5){
    await fixture(async({post})=>{
      for(const body of bodies.slice(i,i+5)){
        const response=await post(body);
        assert.equal(response.status,400,JSON.stringify(body)?.slice(0,60));
        const data=await response.json();
        assert.deepEqual(data,{error:{code:'invalid_input'}});
      }
    },{geoLookup,settings});
  }
}

test('visitor-location rejects every non-address input and never treats it as a fetch target',async()=>batch(null,[
  null,'','not-json','[]',
  {ip:'https://evil.example/api'},
  {ip:'http://127.0.0.1:4322/api/site/visitor'},
  {ip:'//100.100.100.12/x'},
  {ip:'8.8.8.8/24'},
  {ip:'8.8.8.8\\evil'},
  {ip:'2408::1%eth0'},
]));

test('visitor-location rejects private, reserved and non-routable addresses',async()=>batch(null,[
  {ip:'fe80::1'},{ip:'fd7a:115c:a1e0::1'},{ip:'::1'},{ip:'127.0.0.1'},{ip:'10.0.0.1'},
  {ip:'192.168.1.1'},{ip:'100.100.100.11'},{ip:'0.0.0.0'},{ip:'255.255.255.255'},{ip:'224.0.0.1'},
  {ip:'169.254.1.1'},{ip:'172.16.0.1'},{ip:'64:ff9b::8.8.8.8'},
  {ip:'2408::1',url:'http://evil.example'},
  {ip:'8.8.8.8',extra:'field'},
  {ip:{toString:()=>'8.8.8.8'}},
  {ip:'8.8.8.8 '.repeat(80)},
]));

test('visitor-location enforces same-origin, JSON content type and body size',async()=>fixture(async({base,post})=>{
  assert.equal((await post({ip:'8.8.8.8'},{Origin:'https://evil.example'})).status,403);
  assert.equal((await post({ip:'8.8.8.8'},{'Content-Type':'text/plain'})).status,415);
  assert.equal((await post('{"ip":"'.padEnd(2048,'x')+'"}')).status,413);
  assert.equal((await fetch(base+'/api/site/visitor-location')).status,405);
  assert.equal((await fetch(base+'/api/site/visitor-location',{method:'PUT',headers:{'Content-Type':'application/json',Origin:base},body:'{}'})).status,405);
}));

test('visitor-location rate limits by real connection source, not by the submitted ip field',async()=>fixture(async({base,post})=>{
  // 真实来源（127.0.0.1）POST 限流 5/min：换不同的 ip 字段不重置计数。
  for(let i=0;i<5;i++){
    const response=await post({ip:i%2?'8.8.8.8':'2408:8411:6000:10b:64e6:76ff:fe93:f241'});
    assert.equal(response.status,200,String(i));
  }
  const limited=await post({ip:'8.8.8.8'});
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('retry-after'),'60');
  const data=await limited.json();
  assert.deepEqual(data,{error:{code:'rate_limited'}});
}));

test('visitor-location keeps lookup failures bounded and unknown',async()=>fixture(async({base,post})=>{
  const response=await post({ip:'2408:8411:6000:10b:64e6:76ff:fe93:f241'});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data,{place:'远方',country:null,geoStatus:'unknown'});
},{geoLookup:()=>null}));

test('visitor-location stays disabled with the visitor feature and never touches trusted identity fields',async()=>fixture(async({base,post})=>{
  assert.equal((await post({ip:'8.8.8.8'})).status,404);
},{settings:{features:{visitorInfo:false}}}));
