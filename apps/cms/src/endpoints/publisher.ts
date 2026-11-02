import type { Endpoint } from 'payload'
async function proxy(req: Parameters<Endpoint['handler']>[0], retry: boolean | "rollback") {
  if(req.user?.collection !== 'users') return Response.json({error:'Unauthorized'},{status:401})
  if(retry){
    const origin=req.headers.get('origin')
    if(origin && origin!==new URL(req.url!).origin) return Response.json({error:'Forbidden origin'},{status:403})
  }
  const base=process.env.ASTRO_PUBLISHER_URL
  if(!base) return Response.json({state:'not-configured',lastSuccess:null,lastError:'尚未配置自动发布服务',lastAttempt:null,revision:null},{headers:{'Cache-Control':'no-store'}})
  try {
    const url=new URL(base)
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password) throw new Error('Invalid publisher URL')
    const response=await fetch(new URL(retry==='rollback'?'/rollback':retry?'/retry':'/status',url),{method:retry?'POST':'GET',signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'})
    if(!response.ok) throw new Error('Publisher unavailable')
    const body=await response.json()
    const result:Record<string,unknown>={}
    for(const key of ['state','lastSuccess','lastError','lastAttempt','revision','localState','remoteState','pollError','lastChecked','lastRemoteAttempt']) result[key]=typeof body[key]==='string'?body[key].slice(0,2000):null
    result.remotePending=body.remotePending===true
    result.queued=body.queued===true
    return Response.json(result,{headers:{'Cache-Control':'no-store'}})
  } catch {
    return Response.json({state:'unavailable',lastError:'发布服务不可用，请检查服务端配置和连接。',lastSuccess:null,lastAttempt:null,revision:null},{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
export const publisherStatus:Endpoint={path:'/publisher/status',method:'get',handler:req=>proxy(req,false)}
export const publisherRetry:Endpoint={path:'/publisher/retry',method:'post',handler:req=>proxy(req,true)}

export const publisherRollback:Endpoint={path:'/publisher/rollback',method:'post',handler:req=>proxy(req,'rollback')}
