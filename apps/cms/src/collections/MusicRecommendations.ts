import type {CollectionConfig} from 'payload'
import {timingSafeEqual} from 'node:crypto'
import {isIP} from 'node:net'
import {storeFor} from '../endpoints/guestbook'
import {GuestbookError} from '../lib/guestbook'
import {parseRecommendation,submitRecommendation} from '../lib/music-recommendations'
const admin:NonNullable<CollectionConfig['access']>['read']=({req})=>req.user?.collection==='users'
const deny=()=>false
export const MusicRecommendations:CollectionConfig={slug:'music-recommendations',labels:{singular:'访客荐歌',plural:'访客荐歌'},admin:{group:'互动管理',useAsTitle:'content',defaultColumns:['content','createdAt'],description:'仅管理员可见。访客推荐不会自动公开、抓取音源或加入歌单；确认版权后自行添加音乐。未保存荐歌者原始 IP。'},access:{create:deny,read:admin,update:admin,delete:admin},fields:[{name:'content',label:'推荐内容（歌名、作者或理由）',type:'textarea',required:true,maxLength:300}],endpoints:[{path:'/submit',method:'post',handler:async(req)=>{
 try{
  const expected=Buffer.from(process.env.GUESTBOOK_INTERNAL_KEY||''),supplied=Buffer.from(req.headers.get('X-Guestbook-Key')||''),ip=req.headers.get('X-Guestbook-IP')||''
  if(!expected.length||expected.length!==supplied.length||!timingSafeEqual(expected,supplied)||!isIP(ip)||ip.includes('%'))throw new GuestbookError(403)
  const canonicalIP=isIP(ip)===6?new URL(`http://[${ip}]`).hostname.slice(1,-1):ip
  const {content}=await parseRecommendation(req)
  const result=await submitRecommendation(content,canonicalIP,{claim:storeFor(req.payload).claim,save:data=>req.payload.create({collection:'music-recommendations' as never,overrideAccess:true,data:data as never})},{PAYLOAD_SECRET:process.env.PAYLOAD_SECRET})
  return Response.json(result,{status:202,headers:{'Cache-Control':'no-store'}})
 }catch(error){const status=error instanceof GuestbookError?error.status:503;return Response.json({error:status===429?'try_later':status===422||status===400?'invalid_request':'unavailable'},{status,headers:{'Cache-Control':'no-store'}})}
}}]}
