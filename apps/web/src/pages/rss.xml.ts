import type { APIRoute } from 'astro'
import { loadSite } from '../lib/site'
import { displayBrand } from '../lib/format'
import { buildRss } from '../lib/rss.mjs'

export const GET: APIRoute = async ({ site }) => {
  const data = await loadSite()
  const origin = (data.settings.seo?.siteURL || site?.origin || 'http://localhost:8080').replace(/\/$/, '')
  const xml = buildRss({
    origin,
    title: displayBrand(data.settings.brand),
    description: data.settings.seo?.description || '个人杂志与技术实验室',
    posts: data.posts,
    moments: data.moments,
  })
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } })
}
