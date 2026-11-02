import {isIP} from 'node:net';

const COUNTRIES=Object.freeze({
  AD:'安道尔',AE:'阿联酋',AF:'阿富汗',AG:'安提瓜和巴布达',AI:'安圭拉',AL:'阿尔巴尼亚',AM:'亚美尼亚',AO:'安哥拉',AR:'阿根廷',AT:'奥地利',AU:'澳大利亚',AZ:'阿塞拜疆',
  BA:'波黑',BB:'巴巴多斯',BD:'孟加拉国',BE:'比利时',BF:'布基纳法索',BG:'保加利亚',BH:'巴林',BI:'布隆迪',BJ:'贝宁',BN:'文莱',BO:'玻利维亚',BR:'巴西',BS:'巴哈马',BT:'不丹',BW:'博茨瓦纳',BY:'白俄罗斯',BZ:'伯利兹',
  CA:'加拿大',CD:'刚果（金）',CF:'中非',CG:'刚果（布）',CH:'瑞士',CI:'科特迪瓦',CL:'智利',CM:'喀麦隆',CN:'中国',CO:'哥伦比亚',CR:'哥斯达黎加',CU:'古巴',CV:'佛得角',CY:'塞浦路斯',CZ:'捷克',
  DE:'德国',DJ:'吉布提',DK:'丹麦',DM:'多米尼克',DO:'多米尼加',DZ:'阿尔及利亚',
  EC:'厄瓜多尔',EE:'爱沙尼亚',EG:'埃及',ER:'厄立特里亚',ES:'西班牙',ET:'埃塞俄比亚',
  FI:'芬兰',FJ:'斐济',FR:'法国',
  GA:'加蓬',GB:'英国',GD:'格林纳达',GE:'格鲁吉亚',GH:'加纳',GR:'希腊',GT:'危地马拉',GN:'几内亚',GY:'圭亚那',
  HK:'香港',HN:'洪都拉斯',HR:'克罗地亚',HT:'海地',HU:'匈牙利',
  ID:'印度尼西亚',IE:'爱尔兰',IL:'以色列',IN:'印度',IQ:'伊拉克',IR:'伊朗',IS:'冰岛',IT:'意大利',
  JM:'牙买加',JO:'约旦',JP:'日本',
  KE:'肯尼亚',KG:'吉尔吉斯斯坦',KH:'柬埔寨',KR:'韩国',KW:'科威特',KZ:'哈萨克斯坦',
  LA:'老挝',LB:'黎巴嫩',LK:'斯里兰卡',LR:'利比里亚',LT:'立陶宛',LU:'卢森堡',LV:'拉脱维亚',LY:'利比亚',
  MA:'摩洛哥',MC:'摩纳哥',MD:'摩尔多瓦',ME:'黑山',MG:'马达加斯加',MK:'北马其顿',ML:'马里',MM:'缅甸',MN:'蒙古',MO:'澳门',MR:'毛里塔尼亚',MT:'马耳他',MU:'毛里求斯',MV:'马尔代夫',MW:'马拉维',MX:'墨西哥',MY:'马来西亚',MZ:'莫桑比克',
  NA:'纳米比亚',NE:'尼日尔',NG:'尼日利亚',NI:'尼加拉瓜',NL:'荷兰',NO:'挪威',NP:'尼泊尔',NZ:'新西兰',
  OM:'阿曼',
  PA:'巴拿马',PE:'秘鲁',PH:'菲律宾',PK:'巴基斯坦',PL:'波兰',PR:'波多黎各',PS:'巴勒斯坦',PT:'葡萄牙',PY:'巴拉圭',
  QA:'卡塔尔',
  RO:'罗马尼亚',RS:'塞尔维亚',RU:'俄罗斯',RW:'卢旺达',
  SA:'沙特阿拉伯',SD:'苏丹',SE:'瑞典',SG:'新加坡',SI:'斯洛文尼亚',SK:'斯洛伐克',SN:'塞内加尔',SO:'索马里',SR:'苏里南',SV:'萨尔瓦多',SY:'叙利亚',
  TH:'泰国',TJ:'塔吉克斯坦',TM:'土库曼斯坦',TN:'突尼斯',TR:'土耳其',TT:'特立尼达和多巴哥',TW:'中国台湾',TZ:'坦桑尼亚',
  UA:'乌克兰',UG:'乌干达',US:'美国',UY:'乌拉圭',UZ:'乌兹别克斯坦',
  VA:'梵蒂冈',VE:'委内瑞拉',VN:'越南',
  YE:'也门',ZA:'南非',ZM:'赞比亚',ZW:'津巴布韦'
});

const CN_PROVINCES=Object.freeze({
  AH:'安徽',BJ:'北京',CQ:'重庆',FJ:'福建',GD:'广东',GS:'甘肃',GX:'广西',GZ:'贵州',HA:'河南',HB:'湖北',HE:'河北',HI:'海南',HL:'黑龙江',HN:'湖南',JL:'吉林',JS:'江苏',JX:'江西',LN:'辽宁',NM:'内蒙古',NX:'宁夏',QH:'青海',SC:'四川',SD:'山东',SH:'上海',SN:'陕西',SX:'山西',TJ:'天津',TW:'中国台湾',XJ:'新疆',XZ:'西藏',YN:'云南',ZJ:'浙江',MO:'澳门',HK:'香港'
});
const CN_EN=Object.freeze({
  anhui:'安徽',beijing:'北京',chongqing:'重庆',fujian:'福建',gansu:'甘肃',guangdong:'广东',guangxi:'广西','guangxi zhuang':'广西',guizhou:'贵州',hainan:'海南',hebei:'河北',heilongjiang:'黑龙江',henan:'河南',hubei:'湖北',hunan:'湖南','inner mongolia':'内蒙古','nei mongol':'内蒙古',jiangsu:'江苏',jiangxi:'江西',jilin:'吉林',liaoning:'辽宁',ningxia:'宁夏','ningxia hui':'宁夏',qinghai:'青海',shaanxi:'陕西',shandong:'山东',shanghai:'上海',shanxi:'山西',sichuan:'四川',tianjin:'天津',tibet:'西藏',xizang:'西藏',xinjiang:'新疆','xinjiang uygur':'新疆',yunnan:'云南',zhejiang:'浙江','hong kong':'香港',macao:'澳门',macau:'澳门',taiwan:'中国台湾'
});

const clean=ip=>ip?.replace(/^::ffff:/,'')||'';

export function isInternal(ip) {
  const value=clean(ip);
  if(!value)return false;
  if(value==='::1')return true;
  return /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|f[cd][0-9a-f]{0,2}:|fe80:)/i.test(value);
}

function zhName(names) {
  if(!names||typeof names!=='object')return '';
  const text=names['zh-CN']||names.zh||'';
  return typeof text==='string'?text.trim():'';
}

function stripAdmin(name) {
  return String(name||'').trim().replace(/(维吾尔自治区|壮族自治区|回族自治区|自治区|特别行政区|省|市|地区|盟|自治州)$/,'');
}

function provinceName(record) {
  const first=Array.isArray(record?.subdivisions)?record.subdivisions[0]:null;
  const iso=String(first?.iso_code||'').replace(/^CN-/,'').toUpperCase();
  if(CN_PROVINCES[iso])return CN_PROVINCES[iso];
  const en=String(first?.names?.en||'').trim().toLowerCase().replace(/\s+province$/,'').replace(/\s+autonomous region$/,'');
  if(CN_EN[en])return CN_EN[en];
  const named=stripAdmin(zhName(first?.names));
  if(named==='台湾')return '中国台湾';
  return named.slice(0,20);
}

export function recordFromRegionLine(line) {
  const parts=String(line||'').split('|').map(s=>String(s||'').trim());
  if(parts.length<4)return null;
  const last=parts.at(-1)||'';
  const isoStyle=/^[A-Z]{2}$/.test(last);
  let nation, province;
  if(isoStyle && parts.length>=5){
    nation=parts[0];
    province=parts[1];
  } else {
    nation=parts[0];
    province=parts[2];
  }
  if(nation!=='中国'||!province||province==='0')return null;
  return {
    country:{iso_code:'CN'},
    subdivisions:[{names:{'zh-CN':province}}]
  };
}

export function recordFromQueryPayload(data) {
  if(!data||typeof data!=='object'||data.error===true||data.status==='fail')return null;
  const iso=String(data.country_code||data.countryCode||(/^[A-Z]{2}$/.test(String(data.country||''))?data.country:'')).toUpperCase();
  if(iso){
    if(iso==='TW')return {country:{iso_code:'TW'}};
    if(iso!=='CN')return {country:{iso_code:iso}};
    const region=data.regionName||data.region||data.pro||'';
    const city=typeof data.city==='string'?data.city:'';
    const province=stripAdmin(region)||stripAdmin(city);
    if(!province)return {country:{iso_code:'CN'}};
    if(province==='台湾'||String(region||city).trim().toLowerCase()==='taiwan')return {country:{iso_code:'TW'}};
    return {country:{iso_code:'CN'},subdivisions:[{iso_code:data.region_code,names:{'zh-CN':province,en:String(region||city).trim()}}]};
  }
  const location=data.data?.location||data.data?.country||[data.pro,data.city].filter(Boolean).join('–');
  if(!location)return null;
  const parts=String(location).replace(/[—]/g,'–').split(/[–|\t]/).map(part=>String(part||'').trim().replace(/\s+.+$/,'')).filter(part=>part&&part!=='0');
  if(!parts.length)return null;
  const nation=stripAdmin(parts[0]);
  if(nation==='中国'||nation==='中华人民共和国'){
    const province=stripAdmin(parts[1]||'');
    if(!province)return {country:{iso_code:'CN'}};
    if(province==='台湾')return {country:{iso_code:'TW'}};
    return {country:{iso_code:'CN'},subdivisions:[{names:{'zh-CN':province}}]};
  }
  if(nation==='台湾')return {country:{iso_code:'TW'}};
  const countryIso=Object.entries(COUNTRIES).find(([,name])=>name===nation)?.[0];
  if(countryIso)return {country:{iso_code:countryIso}};
  return {country:{names:{'zh-CN':nation}}};
}

export function displayName(record) {
  const iso=String(record?.country?.iso_code||'').toUpperCase();
  if(!iso){
    const named=stripAdmin(zhName(record?.country?.names));
    if(named==='台湾')return '中国台湾';
    return named.slice(0,20);
  }
  if(iso==='CN')return provinceName(record)||COUNTRIES.CN;
  return COUNTRIES[iso]||zhName(record?.country?.names).slice(0,20);
}

export function visitorPlace(ip, {lookup}={}) {
  const value=clean(ip);
  const ipVersion=isIP(value)||null;
  if(!ipVersion)return {ip:'',place:'远方',country:null,ipVersion:null,geoStatus:'unknown'};
  if(isInternal(value))return {ip:value,place:'内网',country:null,ipVersion,geoStatus:'internal'};
  if(typeof lookup!=='function')return {ip:value,place:'远方',country:null,ipVersion,geoStatus:'unconfigured'};
  let record=null;
  try {record=lookup(value);} catch {record=null;}
  const country=displayName(record)||null;
  if(!country)return {ip:value,place:'远方',country:null,ipVersion,geoStatus:'unknown'};
  return {ip:value,place:country,country,ipVersion,geoStatus:'ok'};
}

export function reconcileRecords(records) {
  const usable=(Array.isArray(records)?records:[]).map(record=>{
    const name=displayName(record);
    return name?{record,name}:null;
  }).filter(Boolean);
  if(!usable.length)return null;
  const counts=new Map();
  const firstIndex=new Map();
  for(let i=0;i<usable.length;i++){
    const {name}=usable[i];
    counts.set(name,(counts.get(name)||0)+1);
    if(!firstIndex.has(name))firstIndex.set(name,i);
  }
  let names=[...counts.keys()];
  const beijing=counts.get('北京')||0;
  const rivals=names.filter(name=>name!=='北京');
  if(beijing&&rivals.length){
    const best=Math.max(...rivals.map(name=>counts.get(name)));
    if(best>=beijing)names=rivals;
  }
  // Tie-break by first occurrence (source priority order), not localeCompare:
  // zh collation made 黑龙江 beat 辽宁 by Unicode order on 1:1 ties.
  names.sort((a,b)=>(counts.get(b)-counts.get(a))||(firstIndex.get(a)-firstIndex.get(b)));
  const winner=names[0];
  return usable.find(item=>item.name===winner).record;
}

export async function openGeoLookup(_path, _regionPath, _regionPathV6, options={}) {
  // Online-only. Legacy database paths/env and localLookup are intentionally ignored.
  // Never return a query provider's raw response (it may contain the origin's IP).
  const queryUrls=queryUrlList(options);
  const fetchFn=options.fetchFn||globalThis.fetch;
  if(!queryUrls.length||typeof fetchFn!=='function')return null;
  const cache=new Map(),inflight=new Map();
  async function resolve(value){
    const records=await Promise.all(queryUrls.map(async url=>{
      try {
        const response=await fetchFn(url.replaceAll('{ip}',value),{cache:'no-store',headers:{Accept:'application/json','User-Agent':'personal-site-geo'},signal:AbortSignal.timeout(options.timeoutMs??2000)});
        if(response?.ok)return recordFromQueryPayload(await response.json());
      } catch {}
      return null;
    }));
    const record=reconcileRecords(records);
    // Only successful geography gets a long cache; transient failures must recover.
    if(record)cache.set(value,{record,exp:Date.now()+6*60*60*1000});
    if(cache.size>4000)cache.delete(cache.keys().next().value);
    return record;
  }
  return async ip=>{
    const value=clean(ip);
    if(!isIP(value)||isInternal(value))return null;
    const hit=cache.get(value);
    if(hit&&hit.exp>Date.now())return hit.record;
    if(!inflight.has(value))inflight.set(value,resolve(value).finally(()=>inflight.delete(value)));
    return inflight.get(value);
  };
}

const DEFAULT_QUERY_URLS=Object.freeze([
  'https://ip.zxinc.org/api.php?type=json&ip={ip}',
  'http://ip-api.com/json/{ip}?lang=zh-CN&fields=status,country,countryCode,regionName,city,query',
  'https://ipapi.co/{ip}/json/',
]);

function queryUrlList(options) {
  if(Array.isArray(options.queryUrls))return options.queryUrls.map(sanitizeQueryUrl).filter(Boolean);
  if(options.queryUrl!==undefined)return [sanitizeQueryUrl(options.queryUrl)].filter(Boolean);
  const fromEnv=(process.env.GEOIP_QUERY_URLS||'').split(',').map(part=>sanitizeQueryUrl(part.trim())).filter(Boolean);
  if(fromEnv.length)return fromEnv;
  const extra=sanitizeQueryUrl(process.env.GEOIP_QUERY_URL);
  return extra?[extra,...DEFAULT_QUERY_URLS.filter(url=>url!==extra)]:DEFAULT_QUERY_URLS.slice();
}

function sanitizeQueryUrl(url) {
  if(!url)return null;
  try {
    if(!String(url).includes('{ip}'))return null;
    const probe=new URL(String(url).replaceAll('{ip}','1.1.1.1'));
    if(!['https:','http:'].includes(probe.protocol)||probe.username||probe.password)return null;
    return String(url);
  } catch {return null;}
}
