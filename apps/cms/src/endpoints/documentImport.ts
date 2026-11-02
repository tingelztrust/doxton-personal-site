import type { Endpoint } from 'payload'
import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto'
import { parseDocument, type Node } from '../importer/parse'
const limit=5*1024*1024
function sign(value:string,secret:string) { return createHmac('sha256',secret).update(value).digest('hex') }
export const documentImport: Endpoint = {
 path:'/import-document', method:'post',
 handler: async req => {
  if (req.user?.collection !== 'users') return Response.json({error:'请先登录管理员账号'},{status:401})
  const created: (string|number)[]=[]
  try {
   const size=Number(req.headers.get('content-length'))
   if (size > limit) return Response.json({error:'文件不能超过 5 MB'},{status:413})
   const filename=decodeURIComponent(req.headers.get('x-document-name') || '')
   if (!/\.(txt|docx)$/i.test(filename)) throw new Error('仅支持 .docx 和 UTF-8 .txt')
   if (!req.body) throw new Error('没有收到文件')
   const reader=req.body.getReader(); const chunks:Uint8Array[]=[];let total=0
   while (true) { const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw new Error('文件不能超过 5 MB')}chunks.push(value) }
   const result=await parseDocument(Buffer.concat(chunks),filename)
   for (const image of result.images) {
    const media=await req.payload.create({collection:'media',req,overrideAccess:false,data:{alt:image.alt,visibility:'private'},file:{data:image.bytes,mimetype:image.mime,name:`import-${randomUUID()}.png`,size:image.bytes.length}})
    created.push(media.id)
   }
   const replace=(node:Node):Node => node.type==='import-image' ? {type:'upload',version:3,relationTo:'media',value:created[Number(node.index)],fields:{}} : {...node,...(node.children?{children:node.children.map(replace)}:{})}
   const content={root:replace(result.content.root)}
   const value=Buffer.from(JSON.stringify({ids:created,user:req.user.id,expires:Date.now()+3600000})).toString('base64url')
   return Response.json({content,warnings:result.warnings,mediaIDs:created,cleanupToken:`${value}.${sign(value,req.payload.secret)}`})
  } catch(error) {
   for (const id of created) { try { await req.payload.delete({collection:'media',id,req,overrideAccess:false}) } catch { req.payload.logger.error({msg:'Document import media cleanup failed',mediaID:id}) } }
   return Response.json({error:error instanceof Error ? error.message : '文档解析失败，正文未修改'},{status:400})
  }
 },
}
export const cleanupImport: Endpoint={path:'/import-cleanup',method:'post',handler:async req=>{
 if(req.user?.collection!=='users')return Response.json({error:'未登录'},{status:401})
 try {
  const token=req.headers.get('x-import-cleanup')||''; if(token.length>4000)throw Error()
  const [value,signature]=token.split('.');const expected=sign(value,req.payload.secret)
  if(!signature || signature.length!==expected.length || !timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw Error()
  const data=JSON.parse(Buffer.from(value,'base64url').toString())
  if(data.user!==req.user.id || data.expires<Date.now() || !Array.isArray(data.ids) || data.ids.length>20)throw Error()
  for(const id of data.ids)await req.payload.delete({collection:'media',id,req,overrideAccess:false})
  return Response.json({ok:true})
 }catch{return Response.json({error:'清理凭据无效或清理失败，请检查媒体库'},{status:400})}
}}
