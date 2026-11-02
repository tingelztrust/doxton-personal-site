import type { APIRoute } from 'astro'
import { loadSite } from '../lib/site'
import { plainText } from '../lib/lexical'
import { momentHref, momentExcerpt } from '../lib/moments.mjs'

export const GET: APIRoute = async () => {
  const site = await loadSite()
  const items = [
    ...site.posts.map((p) => ({ title: p.title, href: `/posts/${p.slug}`, kind: '文章', text: `${p.excerpt || ''} ${plainText((p.content as any)?.root)}` })),
    ...site.moments.map((m) => ({ title: m.title?.trim() || momentExcerpt(m.content, 24), href: momentHref(m.id), kind: '动态', text: m.content })),
  ]
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
}