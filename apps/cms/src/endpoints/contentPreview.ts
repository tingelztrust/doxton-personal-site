import type { Endpoint } from 'payload'
import { renderContentPreview, publicContentPath } from '../lib/contentPreview'
const collections = ['posts', 'moments', 'pages'] as const
export const contentPreview: Endpoint = {
  path: '/content-preview',
  method: 'get',
  handler: async (req) => {
    const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' }
    if (!req.user || req.user.collection !== 'users') return Response.json({ error: '请先登录管理后台' }, { status: 403, headers })
    const url = new URL(req.url || '', 'http://localhost')
    const collection = url.searchParams.get('collection') || ''
    const id = url.searchParams.get('id') || ''
    if (!(collections as readonly string[]).includes(collection) || !/^\d+$/.test(id)) return Response.json({ error: '无效的内容预览请求' }, { status: 400, headers })
    try {
      const doc = await req.payload.findByID({ collection: collection as (typeof collections)[number], id, draft: true, depth: 0, overrideAccess: false, req })
      const path = publicContentPath(collection, doc as unknown as Record<string, unknown>)
      const pageURL = doc._status === 'published' && doc.publishedAt && Date.parse(doc.publishedAt) <= Date.now() && path
        ? `${process.env.SITE_ORIGIN || 'http://localhost:8080'}${path}` : undefined
      return new Response(renderContentPreview(doc as unknown as Record<string, unknown>, pageURL), { headers: { ...headers, 'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'" } })
    } catch {
      return Response.json({ error: '内容不存在或无权访问' }, { status: 404, headers })
    }
  },
}
