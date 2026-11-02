function parseIPv6(value) {
  if(typeof value!=='string'||value.length>45)return null;
  const ip=value.trim();
  if(!ip||ip.includes('%')||!ip.includes(':'))return null;
  if(!/^[0-9a-fA-F:.]+$/.test(ip))return null;
  try {
    const host=new URL('http://['+ip+']').hostname;
    if(!host.includes(':'))return null;
    return ip;
  } catch {
    return null;
  }
}

export function isGlobalIPv6(value) {
  const ip=parseIPv6(value);
  if(!ip)return false;
  const groups=ip.split(':');
  if(groups.length<3||groups.length>8)return false;
  const digits=ip.replace(/[:0]/g,'');
  if(digits===''||digits==='1')return false;
  if(/(^|:)0*:0*ffff(:|$)/i.test(ip)&&ip.toLowerCase().includes('ffff'))return false;
  if(/(:^|::)ffff:/i.test(ip)&&groups.at(-1)?.includes('.'))return false;
  if(ip.includes('.'))return false;
  if(/^f[cd]/i.test(ip))return false;
  if(/^fe[89ab]/i.test(ip))return false;
  if(/^ff/i.test(ip))return false;
  if(/^100:/i.test(ip))return false;
  if(/^2001:db8:/i.test(ip))return false;
  if(/^64:ff9b::/i.test(ip))return false;
  return true;
}

export function isGlobalIP(value) {
  if(typeof value!=='string')return false;
  const ip=value.trim();
  if(ip!==value||!ip||ip.length>45)return false;
  if(ip.includes(':'))return isGlobalIPv6(ip);
  const parts=ip.split('.');
  if(parts.length!==4||parts.some(p=>p===''||p.length>3||/\D/.test(p)||(p.length>1&&p.startsWith('0')))) {
    if(parts.length!==4||parts.some(p=>p===''||/\D/.test(p)))return false;
  }
  if(!/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(ip))return false;
  const octets=ip.split('.').map(Number);
  if(octets.some(n=>n>255))return false;
  if(octets[0]===0||octets[0]===10||octets[0]===127)return false;
  if(octets[0]===169&&octets[1]===254)return false;
  if(octets[0]===172&&octets[1]>=16&&octets[1]<=31)return false;
  if(octets[0]===192&&octets[1]===168)return false;
  if(octets[0]===100&&octets[1]>=64&&octets[1]<=127)return false;
  if(octets[0]>=224)return false;
  return true;
}
