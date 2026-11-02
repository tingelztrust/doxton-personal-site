import { navigation } from '../../../../packages/contracts/navigation.mjs'
import { featuresOf, featureHides } from './features'
import type { Site } from './site'
// 四个主导航直接访问；音乐通过侧栏、页脚与动态页入口访问。
export function siteNav(site: Site) {const top=navigation(site.settings);return {top,columns:top.filter(x=>x.mega).map(x=>({title:x.label,href:x.href,links:x.links})),features:featuresOf(site)}}
export function footerNav(site: Site) {return (site.settings.footerLinks||[]).filter(x=>x.enabled!==false&&x.label&&x.url&&!featureHides(x.url,x.label,featuresOf(site)))}
