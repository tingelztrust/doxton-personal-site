import {createHmac} from 'node:crypto'
import {boundedJSON,GuestbookError} from './guestbook'
export async function parseRecommendation(request:{body?:ReadableStream<Uint8Array>|null}){
 const data=await boundedJSON(request,4096)
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).join(',')!=='content'||typeof data.content!=='string')throw new GuestbookError(422)
 const content=data.content.trim()
 if(!content||[...content].length>300||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(content))throw new GuestbookError(422)
 return {content}
}
export async function submitRecommendation(content:string,ip:string,store:{claim:(key:string,expires:string)=>Promise<boolean>;save:(data:{content:string})=>Promise<unknown>},env:{PAYLOAD_SECRET?:string}){
 if(!env.PAYLOAD_SECRET)throw new GuestbookError(503)
 const digest=createHmac('sha256',env.PAYLOAD_SECRET).update('music:'+ip).digest('hex')
 if(!await store.claim('music-cooldown:'+digest,new Date(Date.now()+60000).toISOString()))throw new GuestbookError(429)
 await store.save({content})
 return {received:true as const}
}
