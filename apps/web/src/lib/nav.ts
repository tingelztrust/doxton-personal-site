import { navigation } from '../../../../packages/contracts/navigation.mjs'
import { featuresOf, featureHides } from './features'
import type { Site } from './site'
// 默认：文章下是最近/精选；动态下是音乐。所有菜单由 Payload 配置覆盖。
export function siteNav(site: Site) {const top=navigation(site.settings);return {top,columns:top.filter(x=>x.mega).map(x=>({title:x.label,href:x.href,links:x.links})),features:featuresOf(site)}}
export function footerNav(site: Site) {return (site.settings.footerLinks||[]).filter(x=>x.enabled!==false&&x.label&&x.url&&!featureHides(x.url,x.label,featuresOf(site)))}
