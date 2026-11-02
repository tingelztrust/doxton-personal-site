import {createHash} from 'node:crypto'
import {postgresAdapter} from '@payloadcms/db-postgres'
import {BlocksFeature,CodeBlock,FixedToolbarFeature,lexicalEditor} from '@payloadcms/richtext-lexical'
import {zh} from '@payloadcms/translations/languages/zh'
import {en} from '@payloadcms/translations/languages/en'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildConfig,type CollectionConfig} from 'payload'
import sharp from 'sharp'
import {enhanceCollection,enhanceMediaFields} from './lib/usability'
import {organizeCollection} from './lib/admin-workflows'
import {fillSlug} from './lib/slug'
import {Users} from './collections/Users'
import {Media} from './collections/Media'
import {Posts} from './collections/Posts'
import {Moments} from './collections/Moments'
import {Pages} from './collections/Pages'
import {Categories} from './collections/Categories'
import {Tags} from './collections/Tags'
import {SocialLinks} from './collections/SocialLinks'
import {Music} from './collections/Extras'
import {MusicRecommendations} from './collections/MusicRecommendations'
import {Guestbook,GuestbookLimits} from './collections/Guestbook'
import {Homepage} from './globals/Homepage'
import {SiteSettings} from './globals/SiteSettings'
import {License} from './globals/License'
import {publisherStatus,publisherRetry,publisherRollback} from './endpoints/publisher'
import {contentPreview} from './endpoints/contentPreview'
const dirname=path.dirname(fileURLToPath(import.meta.url))
const slug=(c:CollectionConfig):CollectionConfig=>({...c,hooks:{...c.hooks,beforeValidate:[...(c.hooks?.beforeValidate||[]),fillSlug]}})
export default buildConfig({
 cookiePrefix:'ps-'+createHash('sha256').update(new URL(process.env.PAYLOAD_PUBLIC_URL||'http://localhost:8080').origin).digest('hex').slice(0,16),
 serverURL:'',cors:[process.env.SITE_ORIGIN||'http://localhost:8080',process.env.PAYLOAD_PUBLIC_URL||'http://localhost:8080'],csrf:[process.env.PAYLOAD_PUBLIC_URL||'http://localhost:8080'],
 i18n:{fallbackLanguage:'zh',supportedLanguages:{zh,en}},
 admin:{user:Users.slug,meta:{titleSuffix:' · 网站内容管理'},importMap:{baseDir:dirname},components:{Nav:'/components/OrderedNav#OrderedNav',views:{dashboard:{Component:'/components/Dashboard#Dashboard'}}}},
 collections:[slug(Posts),Moments,Music,slug(Pages),slug(Categories),slug(Tags),Media,Guestbook,MusicRecommendations,GuestbookLimits,SocialLinks,Users].map(c=>organizeCollection(enhanceCollection(c))),
 globals:[Homepage,SiteSettings,License].map(g=>({...g,fields:enhanceMediaFields(g.fields)})),
 endpoints:[contentPreview,publisherStatus,publisherRetry,publisherRollback,{path:'/open-site',method:'get',handler:async(req)=>{if(req.user?.collection!=='users')return Response.json({error:'Unauthorized'},{status:401});const p=new URL(req.url!).searchParams.get('path')||'/';if(!/^\/(?!\/)(?:posts(?:\/[^?#]*)?|pages\/[^?#]+|moments|music|guestbook)?$/.test(p))return Response.json({error:'Invalid path'},{status:400});return Response.redirect(new URL(p,process.env.SITE_ORIGIN||'http://localhost:8080'),302)}}],
 editor:lexicalEditor({features:({defaultFeatures})=>[...defaultFeatures,FixedToolbarFeature(),BlocksFeature({blocks:[CodeBlock(),{slug:'notice',labels:{singular:'提示框',plural:'提示框'},fields:[{name:'style',type:'select',defaultValue:'info',options:[{label:'说明',value:'info'},{label:'注意',value:'warning'}]},{name:'message',type:'textarea',label:'内容',required:true}]}]})]}),
 secret:process.env.PAYLOAD_SECRET||'',
 typescript:{outputFile:path.resolve(dirname,'payload-types.ts')},
 db:postgresAdapter({pool:{connectionString:process.env.DATABASE_URL||'',max:4},push:process.env.INIT_EMPTY_DATABASE==='1',migrationDir:path.resolve(dirname,'migrations')}),
 graphQL:{disable:true},upload:{limits:{fileSize:256*1024*1024}},sharp
})
