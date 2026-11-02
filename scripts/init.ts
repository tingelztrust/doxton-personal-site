import {getPayload} from 'payload'
import config from '../apps/cms/src/payload.config'
const payload=await getPayload({config})
try{
 if(process.env.RELOCATE_SITE_URL==='1')await payload.updateGlobal({slug:'site-settings',overrideAccess:true,data:{seo:{siteURL:process.env.SITE_ORIGIN}}})
 const count=await payload.count({collection:'users',overrideAccess:true})
 if(count.totalDocs>0){console.log('Existing installation preserved; initial seed skipped.');process.exitCode=0}
 else{
  if(!process.env.INIT_ADMIN_EMAIL||!process.env.INIT_ADMIN_PASSWORD)throw Error('Installer must provide bootstrap administrator credentials')
  await payload.create({collection:'users',overrideAccess:true,data:{email:process.env.INIT_ADMIN_EMAIL,password:process.env.INIT_ADMIN_PASSWORD}})
  await payload.updateGlobal({slug:'homepage',overrideAccess:true,data:{heading:'我的 / 网站',subtitle:'你好，{place}的朋友',introduction:'记录生活，分享想法。',appearance:{heroVisual:'none',typewriter:true},featuredPostsCount:6,recentPostsCount:6,recentMomentsCount:1,modules:[{kind:'featuredPosts',enabled:true},{kind:'recentPosts',enabled:true},{kind:'moments',enabled:true}]}})
  await payload.updateGlobal({slug:'site-settings',overrideAccess:true,data:{brand:process.env.INIT_SITE_NAME||'我的网站',headerTitle:process.env.INIT_SITE_NAME||'我的网站',description:'记录生活，分享想法。',features:{music:true,guestbook:true,visitorInfo:true,poem:false},seo:{siteURL:process.env.SITE_ORIGIN}}})
  console.log('Empty site initialized; categories, posts, moments and music intentionally empty.')
 }
}finally{await payload.destroy()}

// Drizzle schema tooling can retain a worker after the awaited database cleanup.
console.log("Initialization complete; database connections closed.")
process.exit(process.exitCode||0)
