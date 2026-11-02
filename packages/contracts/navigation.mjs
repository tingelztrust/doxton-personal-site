export const defaultNavigation=[
 {label:'首页',target:'home'},
 {label:'文章',target:'posts',children:[{label:'最近文章',target:'recent'},{label:'精选文章',target:'featured'}]},
 {label:'动态',target:'moments',children:[{label:'音乐',target:'music'}]},
 {label:'留言',target:'guestbook'}
];
const routes={home:'/',posts:'/posts',recent:'/posts/recent',featured:'/posts/featured',moments:'/moments',music:'/music',guestbook:'/guestbook'};
export function targetURL(item){
 if(routes[item.target])return routes[item.target];
 if(item.target==='category' && item.category?.slug)return '/posts/category/'+encodeURIComponent(item.category.slug);
 if(item.target==='page' && item.page?.slug)return '/pages/'+encodeURIComponent(item.page.slug);
 const value=String(item.url||'');
 if(item.target==='external' && (/^https?:\/\//i.test(value)||/^mailto:/i.test(value)||/^\/(?!\/)/.test(value)) && !/[\x00-\x20\\]/.test(value))return value;
 return null;
}
export function navigation(settings={}){
 const source=Array.isArray(settings.navigation)?settings.navigation:defaultNavigation;
 const enabled=item=>item.enabled!==false && !(item.target==='music'&&settings.features?.music===false) && !(item.target==='guestbook'&&settings.features?.guestbook===false);
 const link=item=>{const href=targetURL(item);return href?{label:String(item.label||'链接'),href,external:/^https?:\/\//.test(href)}:null};
 return source.filter(enabled).map(item=>{const top=link(item);if(!top)return null;const links=(item.children||[]).filter(enabled).map(link).filter(Boolean);return {...top,links,mega:links.length>0};}).filter(Boolean);
}
export function featuredPosts(posts=[]){return posts.filter(p=>p.featured===true).sort((a,b)=>(a.featuredOrder??0)-(b.featuredOrder??0)||String(b.publishedAt||'').localeCompare(String(a.publishedAt||'')));}
