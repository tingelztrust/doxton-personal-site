type Node = { type?: string; text?: string; tag?: string; children?: Node[]; fields?: Record<string, unknown> }
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]!))
function renderNode(node: Node, depth = 0): string {
  if (depth > 30) return ''
  if (typeof node.text === 'string') return escape(node.text)
  if (node.type === 'linebreak') return '<br>'
  const children = Array.isArray(node.children) ? node.children.map(n => renderNode(n, depth + 1)).join('') : ''
  if (node.type === 'heading') { const tag = /^h[1-6]$/.test(node.tag || '') ? node.tag! : 'h2'; return `<${tag}>${children}</${tag}>` }
  if (node.type === 'paragraph') return `<p>${children}</p>`
  if (node.type === 'quote') return `<blockquote>${children}</blockquote>`
  if (node.type === 'list') return `<ul>${children}</ul>`
  if (node.type === 'listitem') return `<li>${children}</li>`
  if (node.type === 'upload') return '<p class="note">[图片 / 附件：请在编辑器中查看；此处为安全文字预览]</p>'
  if (node.type === 'block' && node.fields) return `<pre>${escape(node.fields.code ?? node.fields.body ?? node.fields.message ?? '[自定义内容块：请在编辑器中查看]')}</pre>`
  return children
}
export function publicContentPath(collection: string | undefined, doc: Record<string, unknown>): string | null {
  if (collection === 'moments') return `/moments${doc.id == null ? '' : `#moment-${encodeURIComponent(String(doc.id))}`}`
  if (!collection || !['posts', 'pages'].includes(collection) || typeof doc.slug !== 'string' || !doc.slug) return null
  return `/${collection}/${encodeURIComponent(doc.slug)}`
}
export function renderContentPreview(doc: Record<string, unknown>, pageURL?: string): string {
  const content = doc.content as {root?: Node} | string | undefined
  const body = typeof content === 'string' ? `<p>${escape(content)}</p>` : content?.root ? renderNode(content.root) : `<p>${escape(doc.description ?? doc.text ?? '')}</p>`
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>内容预览 · ${escape(doc.title ?? '短动态')}</title><style>body{font:17px/1.9 system-ui,sans-serif;max-width:780px;margin:48px auto;padding:0 24px;background:#f7f7f5;color:#202320}h1{line-height:1.3}p{white-space:pre-wrap}.note{font-size:13px;color:#59615c;border-bottom:1px solid #ddd;padding-bottom:16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:16px;background:#eee}blockquote{border-left:3px solid #89958d;margin-left:0;padding-left:18px}</style><main><p class="note">后台内容预览 · 可能包含草稿 · 仅登录用户可见<br>这是安全文字预览，不是 Astro 最终页面。图片、复杂内容块及前台视觉效果需在编辑器或后续 Astro 预览中查看。请先保存最新修改，再刷新本页。</p>${pageURL ? `<p><a href="${escape(pageURL)}" target="_blank" rel="noopener noreferrer">查看已发布页面 ↗</a>（前台同步可能稍有延迟）</p>` : ''}<h1>${escape(doc.title ?? '短动态')}</h1><p>${escape(doc.excerpt ?? '')}</p>${body}</main></html>`
}
