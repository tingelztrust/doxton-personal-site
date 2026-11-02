import {getGlobal,getGuestbookPublic,listPublished,listPublic,type Homepage,type Moment,type PageDoc,type Post,type SiteSettings,type Track} from './payload'
let pending:Promise<any>|undefined
export function loadSite(){return pending??=load()}
async function load(){const [settings,home,posts,moments,pages,categories,tags,social,music,guestbook]=await Promise.all([
 getGlobal<SiteSettings>('site-settings'),getGlobal<Homepage>('homepage'),listPublished<Post>('posts','&sort=-publishedAt'),listPublished<Moment>('moments','&sort=-publishedAt'),listPublished<PageDoc>('pages','&sort=-publishedAt'),
 listPublic<any>('categories','&sort=order'),listPublic<any>('tags','&sort=order'),listPublic<any>('social-links','&sort=order'),listPublic<Track>('music','&sort=order'),getGuestbookPublic()]);return {settings,home,posts,moments,pages,categories,tags,social,music,guestbook}}
export type Site=Awaited<ReturnType<typeof loadSite>>
