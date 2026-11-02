import test from 'node:test';
import assert from 'node:assert/strict';
import {isInternal, visitorPlace, displayName, recordFromRegionLine, recordFromQueryPayload, reconcileRecords, openGeoLookup} from './geo.mjs';

test('private and tailnet addresses stay internal without geo lookup',()=>{
  for (const ip of ['127.0.0.1','::1','10.0.0.8','192.168.100.1','172.16.0.2','100.100.100.10','100.100.100.11','fd7a:115c:a1e0::1','fe80::1']) {
    const v=visitorPlace(ip,{lookup:()=>{throw new Error('must not lookup')}});
    assert.equal(v.place,'内网',ip);assert.equal(v.country,null,ip);assert.equal(v.geoStatus,'internal',ip);
  }
});

test('China uses province and other countries use country names',()=>{
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'TJ'}]}),'天津');
  assert.equal(displayName({country:{iso_code:'CN',names:{'zh-CN':'中国'}},subdivisions:[{iso_code:'GD'}]}),'广东');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{names:{en:'Beijing'}}]}),'北京');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{names:{en:'Shandong'}}]}),'山东');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{names:{en:'Inner Mongolia'}}]}),'内蒙古');
  assert.equal(displayName({country:{iso_code:'CN'}}),'中国');
  assert.equal(displayName({country:{iso_code:'JP'}}),'日本');
  assert.equal(displayName({country:{iso_code:'US'}}),'美国');
  assert.equal(displayName({country:{iso_code:'HK'}}),'香港');
  assert.equal(displayName({country:{iso_code:'MO'}}),'澳门');
  assert.equal(displayName({country:{iso_code:'TW'}}),'中国台湾');
  const cn=visitorPlace('1.2.4.8',{lookup:()=>({country:{iso_code:'CN'},subdivisions:[{iso_code:'TJ'}]})});
  assert.equal(cn.place,'天津');assert.equal(cn.country,'天津');assert.equal(cn.ipVersion,4);assert.equal(cn.geoStatus,'ok');
  const v6=visitorPlace('2400:3200::1',{lookup:()=>({country:{iso_code:'JP'}})});
  assert.equal(v6.place,'日本');assert.equal(v6.ipVersion,6);
});

test('China stays at province and never uses a prefecture city even if the record has one',()=>{
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'LN'}],city:{names:{'zh-CN':'沈阳'}}}),'辽宁');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'LN'}],city:{names:{en:'Shenyang'}}}),'辽宁');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}],city:{names:{'zh-CN':'北京市'}}}),'北京');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'NM'}],city:{names:{'zh-CN':'呼和浩特市'}}}),'内蒙古');
  const liaoning=visitorPlace('219.148.0.1',{lookup:()=>({country:{iso_code:'CN'},subdivisions:[{iso_code:'LN'}],city:{names:{'zh-CN':'沈阳市'}}})});
  assert.equal(liaoning.place,'辽宁');assert.equal(liaoning.country,'辽宁');
});

test('ip2region region lines map China to province and label Taiwan as 中国台湾',()=>{
  assert.equal(displayName(recordFromRegionLine('中国|0|辽宁省|沈阳市|联通')),'辽宁');
  assert.equal(displayName(recordFromRegionLine('中国|0|北京市|北京市|电信')),'北京');
  assert.equal(displayName(recordFromRegionLine('中国|0|内蒙古自治区|呼和浩特市|移动')),'内蒙古');
  assert.equal(displayName(recordFromRegionLine('中国|辽宁省|沈阳市|联通|CN')),'辽宁');
  assert.equal(displayName(recordFromRegionLine('中国|河北省|石家庄市|电信|CN')),'河北');
  assert.equal(displayName(recordFromRegionLine('中国|辽宁省|抚顺市|联通|CN')),'辽宁');
  assert.equal(displayName(recordFromRegionLine('中国|台湾省|台北市|0|CN')),'中国台湾');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{names:{'zh-CN':'台湾'}}]}),'中国台湾');
  assert.equal(displayName({country:{iso_code:'CN'},subdivisions:[{iso_code:'TW'}]}),'中国台湾');
  assert.notEqual(displayName({country:{iso_code:'TW'}}),'台湾');
  assert.equal(recordFromRegionLine('美国|0|加利福尼亚|0|0'),null);
  assert.equal(recordFromRegionLine('United States|California|0|Google LLC|US'),null);
  assert.equal(recordFromRegionLine('0|0|0|内网IP|内网IP'),null);
});

test('query payloads map China to province, never city, and label Taiwan as 中国台湾',()=>{
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'中国–天津–天津 联通'}})),'天津');
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'中国\t天津市\t\t天津市 中国联通\t无线基站网络'}})),'天津');
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'中国–辽宁–抚顺 联通'}})),'辽宁');
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'中国–辽宁–沈阳 联通'}})),'辽宁');
  assert.notEqual(displayName(recordFromQueryPayload({code:0,data:{location:'中国–辽宁–沈阳 联通'}})),'沈阳');
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'中国–台湾 中华电信'}})),'中国台湾');
  assert.equal(displayName(recordFromQueryPayload({code:0,data:{location:'美国–加利福尼亚州–山景城 谷歌'}})),'美国');
  assert.equal(displayName(recordFromQueryPayload({pro:'天津市',city:'天津市',addr:'天津市 联通'})),'天津');
  assert.equal(recordFromQueryPayload(null),null);
});

test('remote payloads from ip-api and ipapi.co still stop at province',()=>{
  assert.equal(displayName(recordFromQueryPayload({status:'success',country:'中国',countryCode:'CN',regionName:'上海市',city:'上海'})),'上海');
  assert.equal(displayName(recordFromQueryPayload({status:'success',country:'中国',countryCode:'CN',regionName:'北京市',city:'北京'})),'北京');
  assert.equal(displayName(recordFromQueryPayload({country_code:'CN',region:'Shanghai',region_code:'SH',city:'Shanghai',country_name:'China'})),'上海');
  assert.equal(displayName(recordFromQueryPayload({country:'CN',region:'Shanghai',city:'Shanghai'})),'上海');
});

test('conflicting sources drop a lone Beijing headquarters label for Shanghai',()=>{
  const shanghai=recordFromQueryPayload({code:0,data:{location:'中国–上海–上海 电信'}});
  const beijing=recordFromQueryPayload({status:'success',countryCode:'CN',regionName:'北京市'});
  const ipapi=recordFromQueryPayload({country_code:'CN',region:'Shanghai',region_code:'SH'});
  assert.equal(displayName(reconcileRecords([shanghai,beijing,ipapi,beijing])),'上海');
  assert.equal(displayName(reconcileRecords([beijing,beijing,beijing])),'北京');
  assert.equal(displayName(reconcileRecords([beijing,recordFromQueryPayload({code:0,data:{location:'中国–辽宁–沈阳 联通'}})])),'辽宁');
});

test('tied sources resolve by source priority order, not Unicode collation',()=>{
  const liaoning=recordFromQueryPayload({code:0,data:{location:'中国\t辽宁省\t\t辽宁省 中国联通\t无线基站网络'}});
  const heilongjiang=recordFromQueryPayload({country_code:'CN',region:'Heilongjiang',region_code:'HL'});
  // 1:1 tie: the earlier source (zxinc 辽宁) must win even though 黑 sorts before 辽.
  assert.equal(displayName(reconcileRecords([liaoning,heilongjiang])),'辽宁');
  assert.equal(displayName(reconcileRecords([heilongjiang,liaoning])),'黑龙江');
  // Production incident: [辽宁, 北京, 黑龙江] — Beijing demoted, then a 1:1 tie.
  const beijing=recordFromQueryPayload({status:'success',countryCode:'CN',regionName:'北京市'});
  assert.equal(displayName(reconcileRecords([liaoning,beijing,heilongjiang])),'辽宁');
});

test('geo lookup votes across sources instead of trusting a Beijing fallback',async()=>{
  const seen=[];
  const lookup=await openGeoLookup(undefined,undefined,undefined,{
    queryUrls:[
      'https://geo.example/zxinc?ip={ip}',
      'http://geo.example/ipapi/{ip}',
      'https://geo.example/ipapi-co/{ip}',
    ],
    fetchFn:async url=>{
      seen.push(url);
      if(url.includes('zxinc'))return {ok:true,json:async()=>({code:0,data:{location:'中国\t上海市\t\t上海市 中国电信'}})};
      if(url.includes('ipapi-co'))return {ok:true,json:async()=>({country_code:'CN',region:'Shanghai',region_code:'SH'})};
      return {ok:true,json:async()=>({status:'success',countryCode:'CN',regionName:'北京市',city:'北京'})};
    },
    localLookup:()=>({country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}]})
  });
  const record=await lookup('240e:688:48:1000::17');
  assert.equal(displayName(record),'上海');
  assert.equal(seen.length,3);
});

test('local Beijing headquarters does not outvote a remote Shanghai source',async()=>{
  const lookup=await openGeoLookup(undefined,undefined,undefined,{
    queryUrls:[
      'http://geo.example/ipapi/{ip}',
      'https://geo.example/ipapi-co/{ip}',
    ],
    fetchFn:async url=>{
      if(url.includes('ipapi-co'))return {ok:true,json:async()=>({country_code:'CN',region:'Shanghai',region_code:'SH'})};
      return {ok:true,json:async()=>({status:'success',countryCode:'CN',regionName:'北京市'})};
    },
    localLookup:()=>({country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}]})
  });
  assert.equal(displayName(await lookup('240e:688:48:1000::17')),'上海');
});

test('geo lookup prefers the query URL over a wrong local IPv6 headquarters record',async()=>{
  const seen=[];
  const lookup=await openGeoLookup(undefined,undefined,undefined,{
    queryUrl:'https://geo.example/json?ip={ip}',
    fetchFn:async url=>{
      seen.push(url);
      return {ok:true,json:async()=>({code:0,data:{location:'中国–天津–天津 联通'}})};
    },
    localLookup:()=>({country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}]})
  });
  const record=await lookup('2408:8411:6000:10b:64e6:76ff:fe93:f241');
  assert.equal(displayName(record),'天津');
  assert.equal(visitorPlace('2408:8411:6000:10b:64e6:76ff:fe93:f241',{lookup:()=>record}).place,'天津');
  assert.equal(seen.length,1);
  assert.match(seen[0],/2408:8411:6000:10b:64e6:76ff:fe93:f241/);
});

test('online geo sources have a bounded deadline, keep completed source votes and never expose raw myip',async()=>{
 const lookup=await openGeoLookup(undefined,undefined,undefined,{
  queryUrls:['https://geo.example/fast/{ip}','https://geo.example/stalled/{ip}'],timeoutMs:50,
  fetchFn:async(url,{signal})=>{
   if(url.includes('/fast/'))return {ok:true,json:async()=>({myip:'ORIGIN_MUST_NOT_ESCAPE',data:{location:'中国–天津–天津 联通'}})};
   await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  }
 });
 const start=Date.now();
 // Keep the test event loop alive while AbortSignal's unref timer is pending.
 const keepalive=setInterval(()=>{},20);
 try{const record=await lookup('2408:8411:6000::321');assert.equal(displayName(record),'天津');assert.ok(Date.now()-start<250);assert.ok(!JSON.stringify(record).includes('ORIGIN_MUST_NOT_ESCAPE'));}
 finally{clearInterval(keepalive);}
});

test('local database paths and callbacks are ignored even when legacy environment still exists',async()=>{
 let used=false;
 const lookup=await openGeoLookup('/not-a-real.mmdb','/not-a-real-v4.xdb','/not-a-real-v6.xdb',{
  queryUrls:['https://geo.example/{ip}'],
  fetchFn:async()=>({ok:true,json:async()=>({code:0,data:{location:'中国–天津–天津 联通'}})}),
  localLookup:()=>{used=true;return {country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}]};}
 });
 assert.equal(displayName(await lookup('2408:8411:6000::1')),'天津');assert.equal(used,false);
});

test('concurrent lookups of one IP share remote queries and empty results can recover immediately',async()=>{
 let queries=0,healthy=false;
 const lookup=await openGeoLookup(undefined,undefined,undefined,{
  queryUrls:['https://geo.example/{ip}'],
  fetchFn:async()=>{queries++;await new Promise(r=>setTimeout(r,15));return {ok:true,json:async()=>healthy?{country_code:'CN',region:'Tianjin',region_code:'TJ'}:{error:true}};}
 });
 assert.deepEqual(await Promise.all([lookup('1.2.4.8'),lookup('1.2.4.8')]),[null,null]);assert.equal(queries,1);
 healthy=true;assert.equal(displayName(await lookup('1.2.4.8')),'天津');assert.equal(queries,2);
 assert.equal(displayName(await lookup('1.2.4.8')),'天津');assert.equal(queries,2);
});

test('missing database or unknown public IP keeps 远方 and never invents a country',()=>{
  assert.equal(visitorPlace('8.8.8.8').geoStatus,'unconfigured');
  assert.equal(visitorPlace('8.8.8.8').country,null);assert.equal(visitorPlace('8.8.8.8').place,'远方');
  const unknown=visitorPlace('8.8.8.8',{lookup:()=>null});
  assert.equal(unknown.geoStatus,'unknown');assert.equal(unknown.country,null);assert.equal(unknown.place,'远方');
});

test('visitor API maps a trusted public IP through geo lookup',async()=>{
  const {createRuntime}=await import('./server.mjs');
  const {createServer}=await import('node:http');
  const saved={TRUSTED_PROXIES:process.env.TRUSTED_PROXIES};
  process.env.TRUSTED_PROXIES='127.0.0.1';
  const upstream=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.url.startsWith('/api/globals/homepage')?{appearance:{}}:{features:{visitorInfo:true}}));});
  await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${upstream.address().port}`;
  const server=createRuntime({payload:origin,poem:origin+'/poem',cacheMs:0,visitorV6URL:'http://[2001:db8::1]:4321/api/site/visitor',geoLookup:ip=>ip==='1.2.4.8'?{country:{iso_code:'CN'},subdivisions:[{iso_code:'BJ'}]}:{country:{iso_code:'US'}}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {
    const base=`http://127.0.0.1:${server.address().port}`;
    const visitor=await (await fetch(base+'/api/site/visitor',{headers:{'X-Real-IP':'1.2.4.8'}})).json();
    assert.equal(visitor.place,'北京');assert.equal(visitor.country,'北京');assert.equal(visitor.geoStatus,'ok');assert.equal(visitor.ipVersion,4);
    const us=await (await fetch(base+'/api/site/visitor',{headers:{'X-Real-IP':'8.8.8.8'}})).json();
    assert.equal(us.place,'美国');assert.equal(us.country,'美国');
    assert.equal((await (await fetch(base+'/api/site/config')).json()).visitor.v6,null);
  } finally {
    await Promise.all([new Promise(r=>server.close(r)),new Promise(r=>upstream.close(r))]);
    for (const [k,v] of Object.entries(saved)) {if(v===undefined)delete process.env[k];else process.env[k]=v;}
  }
});
