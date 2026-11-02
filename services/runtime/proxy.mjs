import {timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
const clean=s=>String(s||'').replace(/^::ffff:/,'');
export function proxyIdentity(req,trusted=[],bridgeKey=null){
 const supplied=String(req.headers['x-site-bridge-key']||'');
 const authenticated=Boolean(bridgeKey&&Buffer.byteLength(supplied)===Buffer.byteLength(bridgeKey)&&timingSafeEqual(Buffer.from(supplied),Buffer.from(bridgeKey)));
 if(bridgeKey&&!authenticated)throw Object.assign(new Error('bridge_required'),{status:403,code:'bridge_required'});
 let ip=clean(req.socket.remoteAddress);const trustedProxy=authenticated||trusted.includes(ip);
 if(trustedProxy&&isIP(String(req.headers['x-real-ip']||'')))ip=clean(req.headers['x-real-ip']);
 return {ip,trustedProxy};
}
