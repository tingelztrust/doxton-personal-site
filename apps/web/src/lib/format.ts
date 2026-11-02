export function formatDate(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}.${m}.${day}`
}

export function displayBrand(brand?: string | null): string {
  const value = (brand || '我的网站').trim()
  return value || '我的网站'
}

export function progressLabel(value?: string | null): string {
  return ({ 'in-progress': '进行中', completed: '已完成', archived: '已归档' } as Record<string, string>)[value || ''] || value || ''
}

export const TOPIC_TAGS = ['文章精选', '个人随笔', '技术博客'] as const

export function hasTag(post: { tags?: { name?: string | null; slug?: string | null }[] | null }, name: string): boolean {
  return (post.tags || []).some((t) => t.name === name || t.slug === name)
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '未录入'
  const s = Math.round(seconds)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}
