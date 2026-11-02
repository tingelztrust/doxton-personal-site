import type {GlobalConfig} from 'payload'
import {isAdmin,publicRead} from '../lib/content-access'
export const Homepage:GlobalConfig={slug:'homepage',label:'首页内容',admin:{group:'网站外观'},access:{read:publicRead,update:isAdmin,readVersions:isAdmin},versions:{max:20},fields:[
 {name:'heading',type:'text',label:'首页标题',defaultValue:'我的 / 网站',admin:{description:'使用 / 分成两行。'}},
 {name:'subtitle',type:'text',label:'问候语',defaultValue:'你好，{place}的朋友',admin:{description:'{place} 自动替换真实识别位置；失败显示远方。'}},
 {name:'introduction',type:'textarea',label:'首页简介',defaultValue:'记录生活，分享想法。'},
 {name:'portrait',type:'upload',relationTo:'media',label:'悬浮栏头像'},
 {name:'hero',type:'upload',relationTo:'media',label:'首页封面图',admin:{description:'上传自己的普通封面；需要公开展示时请在媒体库设为公开。'}},
 {name:'appearance',type:'group',label:'封面与动画',fields:[{name:'heroVisual',type:'select',label:'首页封面',defaultValue:'none',options:[{label:'不显示封面',value:'none'},{label:'显示上传图片',value:'image'}]},{name:'typewriter',type:'checkbox',label:'标题打字动画',defaultValue:true}]},
 {name:'featuredPostsCount',type:'number',label:'首页精选数量',defaultValue:6,min:0,max:24},
 {name:'recentPostsCount',type:'number',label:'最近文章数量',defaultValue:6,min:0,max:24},
 {name:'recentMomentsCount',type:'number',label:'最近动态数量',defaultValue:1,min:0,max:24},
 {name:'modules',type:'array',label:'首页模块与顺序',defaultValue:[{kind:'featuredPosts',enabled:true},{kind:'recentPosts',enabled:true},{kind:'moments',enabled:true}],maxRows:3,validate:(v)=>new Set((v??[]).map((x:any)=>x.kind)).size===(v??[]).length||'每种模块只可添加一次',fields:[{name:'kind',type:'select',label:'模块',required:true,options:[{label:'精选文章',value:'featuredPosts'},{label:'最近文章',value:'recentPosts'},{label:'最近动态',value:'moments'}]},{name:'title',type:'text',label:'自定义模块标题（可选）'},{name:'enabled',type:'checkbox',label:'显示',defaultValue:true}]},
 {name:'quote',type:'group',label:'可选首页短句',fields:[{name:'line1',type:'text',label:'第一行'},{name:'line2',type:'text',label:'第二行'},{name:'source',type:'text',label:'出处'}]}
]}
