import type {Site} from './site'
export type FeatureFlags={music:boolean;guestbook:boolean}
export function featuresOf(site:Site):FeatureFlags{return {music:site.settings.features?.music===true,guestbook:site.settings.features?.guestbook===true}}
export function isFeaturePathEnabled(href:string,f:FeatureFlags){const p=href.split(/[?#]/)[0];if(p==='/music'||p.startsWith('/music/'))return f.music;if(p==='/guestbook'||p.startsWith('/guestbook/'))return f.guestbook;return true}
export function featureHides(href:string,label:unknown,f:FeatureFlags){return !isFeaturePathEnabled(href,f)}
