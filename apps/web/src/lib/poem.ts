export type Poem={line1:string;line2:string;source?:string;dynasty?:string;author?:string;title?:string}
export function poemSource(p:Poem){return p.source?`—— ${p.source}`:''}
export function poemLines(p:Poem){return `${p.line1}\n${p.line2}`}
export function isPoem(p:unknown):p is Poem{return Boolean(p&&typeof p==='object'&&(p as Poem).line1&&(p as Poem).line2)}
export async function loadPoem():Promise<Poem|null>{return null}
