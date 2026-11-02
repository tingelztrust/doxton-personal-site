import http from 'node:http';
import {apiHandler} from './api.mjs';
import {realpath, stat, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.mp3':'audio/mpeg','.txt':'text/plain','.xml':'application/xml'};
export function createRuntime(options={}) {
  const dist=options.dist || process.env.DIST_DIR || '/state/site/current';
  const api=apiHandler(options);
  return http.createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    try {
      const pathname=decodeURIComponent(req.url.split('?')[0]);
      if(pathname.split('/').some(p=>p.startsWith('.')) || pathname.includes('\\') || pathname.includes('\0')) throw 404;
      if(pathname.startsWith('/api/')) return await api(req,res,pathname);
      if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;return res.end('Method not allowed');}
      const root=await realpath(dist);
      let target=path.resolve(root,'.'+pathname);
      if(target!==root && !target.startsWith(root+'/')) throw 404;
      if((await stat(target)).isDirectory()) target=path.join(target,'index.html');
      target=await realpath(target);
      if(!target.startsWith(root+'/') || !mime[path.extname(target)]) throw 404;
      res.setHeader('Content-Type',mime[path.extname(target)]);
      const body=await readFile(target);
      const ttl=path.extname(target)==='.html'?'public, max-age=0, s-maxage=60'
        :pathname.startsWith('/_astro/')?'public, max-age=31536000, immutable'
        :'public, max-age=300, s-maxage=86400';
      res.setHeader('Cache-Control',ttl);
      res.setHeader('Content-Length',body.length);
      res.end(req.method==='HEAD'?undefined:body);
    } catch {res.statusCode=404;res.end('Not found');}
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const server=createRuntime();
  server.listen(Number(process.env.PORT||4322),process.env.HOST||'0.0.0.0',()=>console.log('site runtime listening'));
}
