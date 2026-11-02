import type { CollectionConfig, Field } from 'payload'
const order:Field={name:'order',type:'number',label:'排序（小值优先）',defaultValue:0}
const icon:Field={name:'icon',type:'text',label:'图标名称 / Emoji',maxLength:80}
const additions:Record<string,Field[]>={moments:[{name:'tags',type:'relationship',relationTo:'tags',hasMany:true,label:'标签'},{name:'pinned',type:'checkbox',label:'置顶',defaultValue:false}],categories:[order,{name:'showInSidebar',type:'checkbox',label:'显示在悬浮栏',defaultValue:true}],tags:[{name:'description',type:'textarea',label:'标签说明'},order],media:[{name:'title',type:'text',label:'素材标题'},{name:'caption',type:'textarea',label:'素材说明'}],'social-links':[icon,{name:'description',type:'textarea',label:'简介'},{name:'avatar',type:'upload',relationTo:'media',label:'头像'}]}

export function enhanceMediaFields(fields:Field[]):Field[] {
 return fields.map(field=>{
  if(field.type==='upload' && field.name!=='audio')return {...field,filterOptions:{mimeType:{like:'image/'}},admin:{...field.admin,description:field.admin?.description||'选择图片；私密素材保持私密，公开展示前请确认可见范围。'}} as Field
  if('fields'in field)return {...field,fields:enhanceMediaFields(field.fields)} as Field
  if(field.type==='tabs')return {...field,tabs:field.tabs.map(tab=>({...tab,fields:enhanceMediaFields(tab.fields)}))}
  return field
 })
}
export function enhanceCollection(collection:CollectionConfig):CollectionConfig {
 const fields=[...collection.fields,...(additions[collection.slug]||[])].map((field):Field=>{
  if('name'in field && field.name==='slug' && field.type==='text')return {...field,validate:(value:any)=>typeof value==='string'&&/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(value)||'网址标识仅允许文字、数字、短横线与下划线',admin:{...field.admin,description:'首次保存时根据标题自动生成；可手动填写。修改标题不改变已有网址标识。'}}
  if(field.type==='relationship')return {...field,admin:{...field.admin,allowCreate:true,allowEdit:true}} as Field
  if(field.type==='group' && 'name' in field && field.name==='seo')return {type:'collapsible',label:'高级：搜索与分享',admin:{initCollapsed:true},fields:[field]}
  return field
 })
 return {...collection,defaultSort:collection.defaultSort||(collection.versions?'-updatedAt':'id'),admin:{...collection.admin,listSearchableFields:collection.admin?.listSearchableFields??(collection.admin?.useAsTitle?[collection.admin.useAsTitle]:undefined)},fields:enhanceMediaFields(fields)}
}
