export const momentColumns = ['title', 'content', '_status', 'publishedAt']

function compact(value: unknown, limit: number): string {
  if (typeof value !== 'string') return ''
  const text = value.replace(/\s+/gu, ' ').trim()
  const chars = Array.from(text)
  return chars.length > limit ? chars.slice(0, limit).join('') + '…' : text
}

export function bodySummary(value: unknown): string {
  return compact(value, 72) || '—'
}

export function momentTitle(row: Record<string, unknown>): string {
  const title = typeof row.title === 'string' ? row.title.trim() : ''
  if (title) return title
  const preview = compact(row.content, 28)
  return preview ? `无标题 · ${preview}` : `无标题动态${row.id == null ? '' : ` #${row.id}`}`
}

export function isLegacyMomentColumns(names: string[]): boolean {
  return names.includes('content') && !names.includes('title') && names.every(name => ['content', '_status', 'publishedAt'].includes(name))
}
