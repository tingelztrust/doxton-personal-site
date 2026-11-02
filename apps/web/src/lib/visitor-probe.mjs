// Fixed domestic third-party probes; never expose a site origin.
import {isGlobalIPv6,isGlobalIP} from '../../../../services/runtime/ip.mjs';
export {isGlobalIPv6};
export const IPV6_PROBE_CN='https://ipv6.ddnspod.com/';
export const IPV4_PROBE_CN='https://ipv4.ddnspod.com/';
const PROBE_TIMEOUT=1200;
const FALLBACK_TIMEOUT=8000;
const CACHE_TTL=5*60*1000;
let cache=null;
let inflight=null;
export function resetVisitorProbe(){cache=null;inflight=null;}
function signalFor(timeout,signal){return AbortSignal.any([AbortSignal.timeout(timeout),signal].filter(Boolean));}
async function probe(fetchFn,url,version,signal){
 const response=await fetchFn(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:signalFor(PROBE_TIMEOUT,signal)});
 if(!response.ok)throw Error('probe_failed');
 const text=await response.text();
 const ip=text.trim();
 if(text.length>64||!isGlobalIP(ip)||(version===6?!isGlobalIPv6(ip):ip.includes(':')))throw Error('invalid_probe_ip');
 return {ip,ipVersion:version};
}
async function locate(fetchFn,result,signal){
 let geo;
 try{
  const response=await fetchFn('/api/site/visitor-location',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({ip:result.ip}),signal:signalFor(FALLBACK_TIMEOUT,signal)});
  if(response.ok)geo=await response.json();
 }catch{}
 return {...result,place:geo?.place||geo?.country||'远方',country:geo?.country??null,geoStatus:geo?.geoStatus||'unknown',source:result.ipVersion===6?'external_ipv6':'external_ipv4'};
}
async function resolve(fetchFn,signal){
 const four=probe(fetchFn,IPV4_PROBE_CN,4,signal).catch(()=>null);
 let six;
 try{six=await probe(fetchFn,IPV6_PROBE_CN,6,signal);}catch{}
 const result=six||await four;
 if(signal?.aborted)throw signal.reason;
 if(result)return locate(fetchFn,result,signal);
 const response=await fetchFn('/api/site/visitor',{cache:'no-store',signal:signalFor(FALLBACK_TIMEOUT,signal)});
 if(!response.ok)throw Error('visitor_failed');
 return {...await response.json(),source:'same_origin'};
}
export async function fetchVisitor(fetchFn,_options,signal){
 if(cache&&cache.expires>Date.now())return cache.data;
 if(!inflight)inflight=resolve(fetchFn,signal).finally(()=>{inflight=null;});
 const data=await inflight;
 if(!signal?.aborted&&(data.geoStatus==='ok'||data.geoStatus==='internal'))cache={data,expires:Date.now()+CACHE_TTL};
 return data;
}
