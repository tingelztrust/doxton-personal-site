import type {CollectionConfig,Field,GlobalConfig} from 'payload'
const editorial=new Set(['posts','moments','pages'])
const groupFor:Record<string,string>={media:'素材与链接','social-links':'素材与链接',guestbook:'互动管理',music:'内容管理',users:'系统管理'}
const name=(field:Field)=>'name'in field?field.name:''
function prepare(field:Field):Field {
 if(field.type==='ui')return {...field,admin:{...field.admin,disableListColumn:true}}
 const key=name(field)
 if(key==='slug'&&field.type==='text')return {...field,admin:{...field.admin,position:'sidebar',components:{...field.admin?.components,Field:'/components/SlugField#SlugField'}}}
 if(['publishedAt','order','enabled','progress'].includes(key))return {...field,admin:{...field.admin,position:'sidebar'}} as Field
 return field
}
export function organizeCollection(collection:CollectionConfig):CollectionConfig {
 let fields=collection.fields.map(prepare)
 if(['music'].includes(collection.slug))fields=fields.map(field=>{
  if(name(field)==='enabled')return {...field,admin:{...field.admin,position:'sidebar',components:{...field.admin?.components,Field:'/components/VisibilityControl#VisibilityControl'}}} as Field
  if(name(field)==='public')return {...field,admin:{...field.admin,hidden:true}} as Field
  return field
 })
 if(editorial.has(collection.slug)){
  const first=['title','documentImport','content','images']
  const pick=(keys:string[])=>keys.flatMap(key=>fields.filter(f=>name(f)===key))
  const details=['excerpt','cover','description']
  const relations=['categories','tags','series','relatedPosts','featured','featuredOrder','pinned']
  const firstFields=pick(first),detailFields=pick(details),relationFields=pick(relations)
  const grouped=new Set([...first,...details,...relations])
  fields=[{name:'editorialWorkflow',type:'ui',admin:{disableListColumn:true,components:{Field:'/components/EditorialWorkflow#EditorialWorkflow'}}},...firstFields,
   ...(detailFields.length?[{type:'collapsible',label:'摘要与封面',admin:{initCollapsed:true},fields:detailFields} as Field]:[]),
   ...(relationFields.length?[{type:'collapsible',label:'归类与关联',admin:{initCollapsed:true},fields:relationFields} as Field]:[]),
   ...fields.filter(f=>!grouped.has(name(f)))]
 }
 return {...collection,admin:{...collection.admin,group:groupFor[collection.slug]||collection.admin?.group},fields}
}
