import { mediaURL, type Media } from './payload'

export function escapeHTML(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeHref(url: unknown): string | null {
  if (typeof url !== 'string') return null
  if (/^(https?:|mailto:)/i.test(url) && !/[\s\\]/.test(url) && !/^javascript:/i.test(url)) return url
  if (/^\/(?!\/)/.test(url) && !/[\s\\]/.test(url)) return url
  return null
}

type Node = {
  type?: string
  text?: string
  format?: number | string
  tag?: string
  listType?: string
  children?: Node[]
  fields?: Record<string, unknown>
  value?: Media | unknown
  relationTo?: string
  [key: string]: unknown
}

function textHTML(node: Node): string {
  const raw = escapeHTML(node.text)
  const format = typeof node.format === 'number' ? node.format : 0
  let html = raw
  if (format & 16) html = `<code>${html}</code>`
  if (format & 1) html = `<strong>${html}</strong>`
  if (format & 2) html = `<em>${html}</em>`
  if (format & 8) html = `<u>${html}</u>`
  if (format & 4) html = `<s>${html}</s>`
  if (format & 32) html = `<sub>${html}</sub>`
  if (format & 64) html = `<sup>${html}</sup>`
  return html
}

function childrenHTML(nodes: Node[] | undefined, depth: number, used: Set<string>): string {
  if (!nodes || depth > 40) return ''
  return nodes.map((n) => renderNode(n, depth + 1, used)).join('')
}

function slugifyHeading(text: string): string {
  const s = text.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^\p{Letter}\p{Number}-]+/gu, '')
  return s || 'section'
}

function headingID(text: string, used: Set<string>): string {
  const base = slugifyHeading(text)
  let id = base, n = 1
  while (used.has(id)) id = `${base}-${++n}`
  used.add(id)
  return id
}

export type Heading = { id: string; text: string; level: number }

export function collectHeadings(content: unknown): Heading[] {
  const root = (content as { root?: Node })?.root
  const out: Heading[] = []
  const seen = new Set<string>()
  const walk = (node: Node) => {
    if (node.type === 'heading') {
      const text = plainText(node)
      const id = headingID(text, seen)
      const tag = String(node.tag || 'h2')
      out.push({ id, text, level: Number(tag.replace('h', '')) || 2 })
    }
    node.children?.forEach(walk)
  }
  root?.children?.forEach(walk)
  return out
}

export function plainText(node: Node | undefined): string {
  if (!node) return ''
  if (typeof node.text === 'string') return node.text
  return (node.children || []).map(plainText).join('')
}

function renderNode(node: Node, depth: number, used: Set<string>): string {
  if (typeof node.text === 'string') return textHTML(node)
  if (node.type === 'linebreak') return '<br>'
  if (node.type === 'horizontalrule') return '<hr>'
  const inner = childrenHTML(node.children, depth, used)
  if (node.type === 'paragraph') return `<p>${inner || '<br>'}</p>`
  if (node.type === 'heading') {
    const tag = /^h[1-6]$/.test(String(node.tag)) ? String(node.tag) : 'h2'
    const id = headingID(plainText(node), used)
    return `<${tag} id="${escapeHTML(id)}">${inner}</${tag}>`
  }
  if (node.type === 'quote') return `<blockquote>${inner}</blockquote>`
  if (node.type === 'list') {
    const ordered = node.listType === 'number' || node.tag === 'ol'
    const tag = ordered ? 'ol' : 'ul'
    return `<${tag}>${inner}</${tag}>`
  }
  if (node.type === 'listitem') return `<li>${inner}</li>`
  if (node.type === 'link' || node.type === 'autolink') {
    const fields = node.fields || {}
    const doc = fields.doc as {relationTo?: string; value?: {slug?: string} | number} | undefined
    const route = doc?.relationTo && ['posts', 'projects', 'pages', 'albums'].includes(doc.relationTo) && typeof doc.value === 'object' && doc.value?.slug
      ? `/${doc.relationTo}/${encodeURIComponent(doc.value.slug)}` : null
    const href = fields.linkType === 'internal' ? route : safeHref(fields.url || node.url)
    return href ? `<a href="${escapeHTML(href)}" rel="noopener noreferrer"${fields.newTab === true ? ' target="_blank"' : ''}>${inner}</a>` : inner
  }
  if (node.type === 'upload' || node.type === 'image') {
    const media = node.value as Media
    const src = mediaURL(media)
    if (!src) return ''
    const alt = escapeHTML(media?.alt || media?.title || '')
    const caption = media?.caption ? `<figcaption>${escapeHTML(media.caption)}</figcaption>` : ''
    return `<figure><img src="${escapeHTML(src)}" alt="${alt}" loading="lazy" decoding="async">${caption}</figure>`
  }
  if (node.type === 'table') return `<div class="table-wrap"><table>${inner}</table></div>`
  if (node.type === 'tablerow') return `<tr>${inner}</tr>`
  if (node.type === 'tablecell') {
    const tag = node.headerState ? 'th' : 'td'
    const span = (value: unknown) => Number.isInteger(value) && Number(value) > 1 && Number(value) <= 100 ? Number(value) : 1
    return `<${tag}${span(node.colSpan) > 1 ? ` colspan="${span(node.colSpan)}"` : ''}${span(node.rowSpan) > 1 ? ` rowspan="${span(node.rowSpan)}"` : ''}>${inner}</${tag}>`
  }
  if (node.type === 'block') {
    const fields = node.fields || {}
    if (fields.blockType === 'code' || typeof fields.code === 'string') {
      const code = escapeHTML(fields.code || '')
      const lang = escapeHTML(fields.language || '')
      return `<div class="code-block"><button type="button" class="copy-code" data-copy>复制</button><pre><code class="lang-${lang}">${code}</code></pre></div>`
    }
    if (fields.message) {
      const style = fields.style === 'warning' ? 'warning' : 'info'
      return `<aside class="notice notice-${style}">${escapeHTML(fields.message)}</aside>`
    }
    return inner
  }
  return inner
}

export function renderLexical(content: unknown): string {
  const root = (content as { root?: Node })?.root
  if (!root) return ''
  return childrenHTML(root.children, 0, new Set())
}
