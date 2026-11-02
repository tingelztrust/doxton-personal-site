import {proxyIdentity} from './proxy.mjs';
import {visitorPlace, openGeoLookup} from './geo.mjs';
import {isGlobalIP} from './ip.mjs';
import {isIP} from 'node:net';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {clientDevice} from './client-device.mjs';
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
const fail=(status,code)=>{throw Object.assign(new Error(code),{status,code});};
const cleanIP=ip=>ip?.replace(/^::ffff:/,'')||'';
export function apiHandler(options={}) {
 const payload=options.payload||process.env.PAYLOAD_URL||'http://cms:3000';
 const trusted=(process.env.TRUSTED_PROXIES||'').split(',').filter(ip=>isIP(ip));
 const cache=new Map(),buckets=new Map();
 const geoReady=options.geoLookup!==undefined?Promise.resolve(options.geoLookup):openGeoLookup().catch(()=>null);
 async function upstream(url,init={},stream=false,timeoutMs=5000) {
   // JSON has a total deadline. Media only has a response-header deadline:
   // a large FLAC or a slow listener must not be cut off after five seconds.
   const controller=stream?new AbortController():null;
   const timer=controller?setTimeout(()=>controller.abort(),5000):null;
   try {return await fetch(url,{...init,redirect:'error',signal:controller?.signal||AbortSignal.timeout(timeoutMs),headers:{Accept:'application/json',...init.headers}});} catch {fail(502,'upstream_unavailable');}
   finally {if(timer)clearTimeout(timer);}
 }
 async function json(url,fresh=false) {
   const hit=fresh?null:cache.get(url);if(hit&&hit.expires>Date.now()) return hit.data;
   const r=await upstream(url);if(!r.ok) fail(r.status===404?404:502,'upstream_unavailable');
   const text=await r.text();if(text.length>2000000) fail(502,'upstream_too_large');
   const data=JSON.parse(text);if(!fresh)cache.set(url,{data,expires:Date.now()+(options.cacheMs??5000)});return data;
 }
 async function list(collection,extra='') {
   let docs=[];
   for(let page=1;page<=20;page++) {const d=await json(`${payload}/api/${collection}?depth=2&limit=100&page=${page}${extra}`);docs.push(...(d.docs||[]));if(!d.hasNextPage)return docs;}
   fail(502,'upstream_pagination_limit');
 }
 const mediaPath=m=>m&&typeof m==='object'&&m.visibility==='public'&&typeof m.filename==='string'&&!/[\\/\x00]/.test(m.filename)&&!m.filename.startsWith('.')?'/api/site/media/'+encodeURIComponent(m.filename):null;
 function safeURL(s) {try {const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?s:null;}catch{return null;}}
// 方案 B：POST /api/site/visitor-location 只收 {ip}。输入是不可信展示数据，
// 绝不当作 fetch 目标；地理查询走固定 geoLookup，限流按真实连接来源计数。
async function readVisitorLocationBody(req) {
  let raw='';
  for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>1024)fail(413,'body_too_large');}
  let body;
  try {body=JSON.parse(raw);} catch {fail(400,'invalid_input');}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='ip'))fail(400,'invalid_input');
  if(!isGlobalIP(body.ip))fail(400,'invalid_input');
  return body.ip;
}
 return async function(req,res,pathname) {
   const send=(status,data)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));};
   try {
    const {ip,trustedProxy}=proxyIdentity(req,trusted,options.bridgeKey??process.env.BRIDGE_KEY);
    const now=Date.now();for(const [k,v]of buckets)if(v.until<now)buckets.delete(k);
    const key=ip+(req.method==='POST'?':write':':read');
    const bucket=buckets.get(key)||{n:0,until:now+60000};bucket.n++;buckets.set(key,bucket);
    if(buckets.size>10000||bucket.n>(req.method==='POST'?5:120)) {res.setHeader('Retry-After','60');fail(429,'rate_limited');}
    if(!['GET','HEAD','POST'].includes(req.method)) fail(405,'method_not_allowed');
    if(req.method==='POST'&&!['/api/site/guestbook','/api/site/visitor-location','/api/site/music-recommendations'].includes(pathname))fail(405,'method_not_allowed');
    if(pathname==='/api/site/visitor') {
      const settings=await json(payload+'/api/globals/site-settings');if(settings.features?.visitorInfo===false)fail(404,'disabled');
      const lookup=await geoReady;
      const record=typeof lookup==='function'?await Promise.resolve(lookup(ip)):undefined;
      return send(200,{...visitorPlace(ip,{lookup:record===undefined?undefined:()=>record}),...clientDevice(String(req.headers['user-agent']||'').slice(0,1024))});
    }
    if(pathname==='/api/site/visitor-location') {
      if(req.method!=='POST')fail(405,'method_not_allowed');
      const settings=await json(payload+'/api/globals/site-settings');if(settings.features?.visitorInfo===false)fail(404,'disabled');
      const scheme=trustedProxy&&['http','https'].includes(req.headers['x-forwarded-proto'])?req.headers['x-forwarded-proto']:req.socket.encrypted?'https':'http';
      if(req.headers.origin!==`${scheme}://${req.headers.host}`||req.headers['sec-fetch-site']==='cross-site')fail(403,'same_origin_required');
      if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'json_required');
      const asked=await readVisitorLocationBody(req);
      // 上传 IP 只用于展示查询；可信身份始终是 socket/受信 X-Real-IP 的 ip。
      const lookup=await geoReady;
      const record=typeof lookup==='function'?await Promise.resolve(lookup(asked)):undefined;
      const result=visitorPlace(asked,{lookup:record===undefined?undefined:()=>record});
      return send(200,{place:result.place,country:result.country,geoStatus:result.geoStatus});
    }
    const settings=await json(payload+'/api/globals/site-settings');
    const feature=pathname.split('/')[3];
    if(['music','guestbook'].includes(feature)&&settings.features?.[feature]!==true)fail(404,'disabled');
    if(['poem'].includes(feature)&&settings.features?.[feature]===false)fail(404,'disabled');
    if(pathname==='/api/site/config') {
      const home=await json(payload+'/api/globals/homepage');
      return send(200,{guestbook:{ready:settings.features?.guestbook===true && Boolean(process.env.GUESTBOOK_INTERNAL_KEY),siteKey:process.env.GUESTBOOK_SITE_KEY || null},features:pick(settings.features,['music','guestbook','poem','visitorInfo']),homepage:{appearance:pick(home.appearance||{},['heroVisual','typewriter'])},visitor:{v6:null}});
    }
    if(pathname==='/api/site/poem')return send(200,(await json(payload+'/api/globals/homepage')).quote||{});
    if(pathname==='/api/site/music-recommendations') {
      if(req.method!=='POST')fail(405,'method_not_allowed');
      if(settings.features?.music!==true)fail(404,'disabled');
      const scheme=trustedProxy&&['http','https'].includes(req.headers['x-forwarded-proto'])?req.headers['x-forwarded-proto']:req.socket.encrypted?'https':'http';
      if(req.headers.origin!==`${scheme}://${req.headers.host}`||req.headers['sec-fetch-site']==='cross-site')fail(403,'same_origin_required');
      if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'json_required');
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)fail(413,'body_too_large');}
      let body;try{body=JSON.parse(raw)}catch{fail(400,'invalid_json')}
      const content=typeof body?.content==='string'?body.content.trim():'';
      if(!content||[...content].length>300||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(content))fail(400,'invalid_input');
      if(!process.env.GUESTBOOK_INTERNAL_KEY)fail(503,'submission_unconfigured');
      const response=await upstream(payload+'/api/music-recommendations/submit',{method:'POST',headers:{'Content-Type':'application/json','X-Guestbook-Key':process.env.GUESTBOOK_INTERNAL_KEY,'X-Guestbook-IP':ip},body:JSON.stringify({content})});
      if(!response.ok)return send(response.status>=500?503:response.status,{error:{code:response.status===429?'try_later':'submission_rejected'}});
      const result=await response.json();if(response.status!==202||result.received!==true)fail(502,'upstream_invalid_response');
      return send(202,{received:true});
    }
    if(pathname==='/api/site/music')return send(200,{tracks:(await list('music','&where[enabled][equals]=true&sort=order')).filter(d=>d.enabled===true).map(d=>({...pick(d,['id','title','artist','lyrics','playlist']),album:typeof d.album==='string'&&d.album.trim()?d.album:null,cover:mediaPath(d.cover),src:mediaPath(d.audio)||safeURL(d.audioURL)}))});
    if(pathname==='/api/site/guestbook'&&req.method!=='POST') {
      const data=await json(payload+'/api/guestbook/public',true);
      const docs=(data.docs||[]).map(d=>({...pick(d,['id','name','message','place','createdAt']),...(d.pinned===true?{pinned:true}:{}),...(d.featured===true?{featured:true}:{})}));
      return send(200,{docs});
    }
    if(pathname==='/api/site/guestbook') {
      const scheme=trustedProxy&&['http','https'].includes(req.headers['x-forwarded-proto'])?req.headers['x-forwarded-proto']:req.socket.encrypted?'https':'http';
      let origin;try {origin=new URL(req.headers.origin).origin;}catch{fail(403,'same_origin_required');}
      if(origin!==`${scheme}://${req.headers.host}`||req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')fail(403,'same_origin_required');
      if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'json_required');
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16384)fail(413,'body_too_large');}
      let body;try{body=JSON.parse(raw);}catch{fail(400,'invalid_json');}
      if(!body||typeof body.name!=='string'||!body.name.trim()||body.name.length>40||typeof body.message!=='string'||!body.message.trim()||body.message.length>2000)fail(400,'invalid_input');
      if(!process.env.GUESTBOOK_INTERNAL_KEY)fail(503,'submission_unconfigured');
      if(process.env.GUESTBOOK_SITE_KEY&&(!body.token||body.token==='unconfigured'))fail(400,'verification_required');
      if(body.token!==undefined&&(typeof body.token!=='string'||!body.token||body.token==='unconfigured'||body.token.length>4096))fail(400,'invalid_token');
      if(!isIP(ip))fail(400,'invalid_client_ip');
      const lookup=await geoReady;const geo=typeof lookup==='function'?await Promise.resolve(lookup(ip)):undefined;const place=visitorPlace(ip,{lookup:geo===undefined?undefined:()=>geo}).place;
      const response=await upstream(payload+'/api/guestbook/submit',{method:'POST',headers:{'Content-Type':'application/json','X-Guestbook-Key':process.env.GUESTBOOK_INTERNAL_KEY,'X-Guestbook-IP':ip,'X-Guestbook-Place':encodeURIComponent(place||'远方')},body:JSON.stringify(pick(body,['name','message','token']))},false,35000);
      if(!response.ok)return send(response.status>=500?503:response.status,{error:{code:response.status>=500?'moderation_unavailable':'submission_rejected'}});
      const result=await response.json();
      if(response.status!==202||result.received!==true||!['approved','pending'].includes(result.status))fail(502,'upstream_invalid_response');
      return send(202,{received:true,status:result.status});
    }
    if(pathname.startsWith('/api/site/media/')) {
      const filename=pathname.slice('/api/site/media/'.length);
      if(!filename||filename.startsWith('.')||/[\\/\x00]/.test(filename)||filename.length>255)fail(404,'not_found');
      const docs=await list('media','&where[filename][equals]='+encodeURIComponent(filename)+'&where[visibility][equals]=public');
      if(!docs.some(d=>d.filename===filename&&d.visibility==='public'))fail(404,'not_found');
      const headers={};if(req.headers.range&&/^bytes=(?:\d+-\d*|-\d+)$/.test(req.headers.range))headers.Range=req.headers.range;
      let r=await upstream(payload+'/api/media/file/'+encodeURIComponent(filename),{method:req.method==='HEAD'?'HEAD':'GET',headers},true);
      // Payload's file endpoint has no HEAD route. Fall back to GET headers,
      // then cancel the body instead of downloading the entire song.
      if(req.method==='HEAD'&&[404,405].includes(r.status)) {await r.body?.cancel();r=await upstream(payload+'/api/media/file/'+encodeURIComponent(filename),{headers},true);}
      if(r.status===416) {await r.body?.cancel();res.statusCode=416;if(r.headers.has('content-range'))res.setHeader('Content-Range',r.headers.get('content-range'));return res.end();}
      if(!r.ok){await r.body?.cancel();fail(502,'media_unavailable');}
      const type=r.headers.get('content-type')||'application/octet-stream';
      if(!/^(image\/(png|jpeg|gif|webp|avif)|audio\/|video\/)/i.test(type)){await r.body?.cancel();fail(415,'unsafe_media_type');}
      res.statusCode=r.status;for(const h of ['content-type','content-length','content-range','accept-ranges','etag','last-modified'])if(r.headers.has(h))res.setHeader(h,r.headers.get(h));
      if(type.toLowerCase()==='audio/x-m4a')res.setHeader('Content-Type','audio/mp4');
      // Only media proven public by the anonymous CMS query reaches this point.
      res.setHeader('Cache-Control','public, max-age=300, s-maxage=86400');
      if(req.method==='HEAD'){await r.body?.cancel();return res.end();}
      // pipeline propagates backpressure and cancels upstream on disconnect.
      await pipeline(Readable.fromWeb(r.body),res);return;
    }
    fail(404,'not_found');
   }catch(e){if(!res.headersSent)send(e.status||502,{error:{code:e.code||'upstream_invalid_response'}});else res.destroy();}
 };
}
