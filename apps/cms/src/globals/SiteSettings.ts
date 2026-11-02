import type {Field,GlobalConfig} from 'payload'
import {isAdmin,publicRead} from '../lib/content-access'
import {safeNavigationURL,optionalSiteURL} from '../lib/content-validation'
import {defaultNavigation} from '../../../../packages/contracts/navigation.mjs'
const targets=[['首页','home'],['文章','posts'],['最近文章','recent'],['精选文章','featured'],['动态','moments'],['音乐','music'],['留言','guestbook'],['文章分类','category'],['独立页面','page'],['自定义链接','external']].map(([label,value])=>({label,value}))
const menuFields:Field[]=[
 {name:'label',type:'text',label:'显示文字',required:true},
 {name:'target',type:'select',label:'链接到',required:true,defaultValue:'home',options:targets},
 {name:'category',type:'relationship',relationTo: 'categories',label:'选择文章分类',admin:{condition:(_d,s)=>s.target==='category'}},
 {name:'page',type:'relationship',relationTo:'pages',label:'选择独立页面',admin:{condition:(_d,s)=>s.target==='page'}},
 {name:'url',type:'text',label:'自定义地址',validate:(value:unknown,args:any)=>args.siblingData?.target!=='external'?true:safeNavigationURL(value),admin:{condition:(_d,s)=>s.target==='external',description:'支持站内 /路径、HTTPS 外链、mailto；不允许脚本。'}},
 {name:'enabled',type:'checkbox',label:'显示',defaultValue:true}
]
const links:Field[]=[{name:'label',type:'text',required:true,label:'显示文字'},{name:'url',type:'text',required:true,label:'链接地址',validate:safeNavigationURL},{name:'enabled',type:'checkbox',label:'显示',defaultValue:true}]
const blocks=[['个人资料','profile'],['搜索','search'],['文章入口','articles'],['文章标签','tags'],['时间归档','archive'],['动态标签','momentTags'],['快速入口','quickLinks'],['社交链接','social'],['RSS 订阅','subscription']]
export const SiteSettings:GlobalConfig={slug:'site-settings',label:'网站设置',admin:{group:'网站外观',description:'此页内容公开可读，不要填写密码、密钥或私密资料。保存后等待自动发布。'},access:{read:publicRead,update:isAdmin,readVersions:isAdmin},versions:{max:20},fields:[
 {type:'tabs',tabs:[{label:'基本资料',fields:[
 {name:'brand',type:'text',label:'网站名称',required:true,defaultValue:'我的网站'},
 {name:'headerTitle',type:'text',label:'页眉文字',defaultValue:'我的网站'},
 {name:'description',type:'textarea',label:'网站介绍',defaultValue:'记录生活，分享想法。'},
 {name:'tagline',type:'text',label:'一句话介绍'},
 {name:'logo',type:'upload',relationTo:'media',label:'头像 / 标志'},
 {name:'favicon',type:'upload',relationTo:'media',label:'网站图标'}]},
 {label:'导航与页脚',fields:[
 {name:'navigation',type:'array',label:'导航与子菜单',maxRows:12,defaultValue:defaultNavigation,admin:{description:'拖动排序；选择分类或页面即可生成链接，无需填写代码。空列表表示不显示导航。'},fields:[...menuFields,{name: 'children',type:'array',label:'子菜单',maxRows:16,fields:menuFields.map(x=>({...x}))}]},
 {name:'footerText',type:'textarea',label:'页脚 / 备案说明',defaultValue:'记录与分享'},
 {name:'footerLinks',type:'array',label:'页脚链接',maxRows:12,fields:links}]},
 {label:'悬浮栏',fields:[
 {name:'sidebarOrder',type:'array',label:'模块与顺序',maxRows:9,defaultValue:blocks.map(([,kind])=>({kind})),validate:(v)=>new Set((v??[]).map((x:any)=>x.kind)).size===(v??[]).length||'同一模块只能添加一次',fields:[{name:'kind',type:'select',label:'模块',required:true,options:blocks.map(([label,value])=>({label,value}))}]},
 {name:'sidebar',type:'group',label:'模块显隐',fields:blocks.map(([label,name])=>({name,label,type:'checkbox',defaultValue:true}))},
 {name:'sidebarLinks',type:'array',label:'快速入口',maxRows:12,fields:links},
 {name:'socialLinks',type:'relationship',relationTo:'social-links',hasMany:true,label:'展示的社交资料'}]},
 {label:'功能与隐私',fields:[{name:'features',type:'group',label:'功能开关',fields:[
 {name:'music',type:'checkbox',label:'音乐与持续播放器',defaultValue:true},
 {name:'guestbook',type:'checkbox',label:'留言（默认人工审核）',defaultValue:true},
 {name:'visitorInfo',type:'checkbox',label:'访客 IP 与地理问候',defaultValue:true},
 {name:'poem',type:'checkbox',label:'展示首页短句',defaultValue:false}]}]},
 {label:'搜索与分享',fields:[{name:'seo',type:'group',label:'SEO',fields:[{name:'title',type:'text',label:'默认标题'},{name:'description',type:'textarea',label:'默认描述'},{name:'siteURL',type:'text',label:'正式网站地址',validate:optionalSiteURL,admin:{readOnly:true,description:'安装时自动设置；部署地址变更通过安装工具处理。'}},{name:'image',type:'upload',relationTo:'media',label:'分享图片'}]}]}
 ]}
]}
