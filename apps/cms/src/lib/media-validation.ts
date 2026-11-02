import { fileTypeFromBuffer } from 'file-type'
import type { CollectionBeforeOperationHook } from 'payload'
const allowed = new Set(['image/png','image/jpeg','image/webp','image/avif','image/gif','audio/mpeg','audio/ogg','audio/wav','audio/flac','audio/mp4'])
export async function validateMediaBytes(bytes:Buffer,mime:string) {
 const type=await fileTypeFromBuffer(bytes)
 const canonical=(value:string)=>value==='audio/x-m4a'?'audio/mp4':value
 if(!type || !allowed.has(canonical(type.mime)) || canonical(type.mime)!==canonical(mime))throw new Error('素材真实格式与文件类型不符；仅允许常用图片和 MP3/OGG/WAV/FLAC/M4A 音频格式')
}
export function validateMediaSize(size:number,mime:string) {
 const limit=(mime.startsWith('audio/')?256:64)*1024*1024
 if(!Number.isFinite(size)||size<0||size>limit)throw new Error('音频上限 256 MiB，图片上限 64 MiB')
}
export const validateMediaUpload:CollectionBeforeOperationHook=async ({args,operation})=>{
 if((operation==='create'||operation==='update') && args.req.file){
  validateMediaSize(args.req.file.data.length,args.req.file.mimetype)
  await validateMediaBytes(args.req.file.data,args.req.file.mimetype)
 }
 return args
}
