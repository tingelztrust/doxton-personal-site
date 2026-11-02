import { escapeHTML } from './live-data.mjs'
import { momentHref } from './moments.mjs'

function itemDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toUTCString()
}

export function buildRss({ origin, title, description, posts = [], moments = [], builtAt = new Date().toISOString() } = {}) {
  const root = String(origin || 'http://localhost:8080').replace(/\/$/, '')
  const entries = [
    ...posts.filter((p) => p?.slug && p?.title).map((p) => ({
      title: p.title,
      link: `${root}/posts/${p.slug}`,
      guid: `${root}/posts/${p.slug}`,
      date: p.publishedAt,
      description: p.excerpt || '',
    })),
    ...moments.filter((m) => m?.content || m?.title).map((m) => ({
      title: m.title || String(m.content || '').slice(0, 40),
      link: `${root}${momentHref(m.id)}`,
      guid: `${root}/moments/${m.id || m.publishedAt || encodeURIComponent(String(m.title || m.content).slice(0, 24))}`,
      guidIsPermaLink: false,
      date: m.publishedAt,
      description: m.content || '',
    })),
  ].sort((a, b) => Date.parse(b.date || 0) - Date.parse(a.date || 0))
  const items = entries.map((item) => `
    <item>
      <title>${escapeHTML(item.title)}</title>
      <link>${item.link}</link>
      <guid${item.guidIsPermaLink === false ? ' isPermaLink="false"' : ''}>${item.guid}</guid>
      <pubDate>${itemDate(item.date)}</pubDate>
      <description>${escapeHTML(item.description)}</description>
    </item>`).join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${escapeHTML(title || '我的网站')}</title>
<link>${root}</link>
<description>${escapeHTML(description || '个人杂志与技术实验室')}</description>
<language>zh-CN</language>
<lastBuildDate>${itemDate(builtAt)}</lastBuildDate>
${items}
</channel></rss>`
}
