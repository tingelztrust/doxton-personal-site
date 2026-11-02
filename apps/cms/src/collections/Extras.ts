import type { CollectionConfig, Field, Where } from 'payload'
import { adminWrites, isAdmin } from '../lib/content-access'
import { optionalPublicURL } from '../lib/content-validation'
const access:CollectionConfig['access']={...adminWrites,readVersions:isAdmin,read:({req})=>req.user?.collection==='users'?true:({and:[{enabled:{equals:true}},{public:{equals:true}}]} as Where)}
const controls:Field[]=[{name:'order',type:'number',label:'排序（小值优先）',defaultValue:0},{name:'public',type:'checkbox',label:'允许公开读取',defaultValue:false},{name:'enabled',type:'checkbox',label:'启用',defaultValue:false,index:true}]
export const Music:CollectionConfig={slug:'music',labels:{singular:'音乐',plural:'音乐'},admin:{group:'内容管理',useAsTitle:'title',listSearchableFields:['title','artist','album','playlist'],defaultColumns:['title','artist','enabled','public','order'],description:'音乐已接通网站播放器。上传音频后将素材设为公开，并勾选网站展示。'},access,versions:{maxPerDoc:30},defaultSort:'order',fields:[
 {name:'title',type:'text',required:true,label:'歌曲名称'},
 {name:'artist',type:'text',required:true,label:'歌手 / 作者'},
 {name:'album',type:'text',label:'专辑',admin:{description:'仅填写已核对本音频版本的发行专辑；未确认请留空，前台显示专辑未确认。'}},
 {name:'cover',type:'upload',relationTo:'media',label:'封面',filterOptions:{mimeType:{like:'image/'}}},
 {name:'audio',type:'upload',relationTo:'media',label:'音频文件',filterOptions:{mimeType:{like:'audio/'}}},
 {name:'audioURL',type:'text',label:'外部音频链接（与文件二选一）',validate:(value:unknown,args:any)=>{
  if(value && args.siblingData?.audio)return '音频文件与外部链接只能选一个'
  if(!value && !args.siblingData?.audio)return '请选择音频文件或填写公开的 HTTP(S) 音频链接'
  return optionalPublicURL(value)
 }},
 {name:'lyrics',type:'textarea',label:'歌词（可选，纯文本）'},
 {name:'playlist',type:'text',label:'歌单名称',admin:{description:'同一歌单使用相同名称，可在列表筛选。'}},...controls,
]}
