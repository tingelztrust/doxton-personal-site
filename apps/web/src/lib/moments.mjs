export function momentAnchor(id) {
  return id == null ? undefined : `moment-${encodeURIComponent(String(id))}`
}

export function momentHref(id) {
  const anchor = momentAnchor(id)
  return anchor ? `/moments#${anchor}` : '/moments'
}

export function momentExcerpt(value, limit = 160) {
  const text = typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : ''
  const chars = Array.from(text)
  return chars.length > limit ? chars.slice(0, limit).join('') + '…' : text
}

export function sortMoments(items, {pinnedFirst = true} = {}) {
  const timestamp = value => { const n = Date.parse(value || ''); return Number.isFinite(n) ? n : 0 }
  return [...items].sort((a, b) => (pinnedFirst ? Number(b.pinned === true) - Number(a.pinned === true) : 0) || timestamp(b.publishedAt) - timestamp(a.publishedAt))
}

export function tagsForMoment(moment) {
  const seen = new Set()
  return (moment.tags || []).filter(tag => {
    if (typeof tag?.name !== 'string' || !tag.name.trim()) return false
    const key = tag.slug || tag.name
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function momentTagHref(slug) {
  return `/moments/tag/${encodeURIComponent(slug)}`
}

export function collectMomentTags(moments) {
  const tags = new Map()
  for (const moment of moments) for (const tag of tagsForMoment(moment)) {
    if (typeof tag.slug !== 'string' || !tag.slug.trim()) continue
    const current = tags.get(tag.slug)
    if (current) current.count++
    else tags.set(tag.slug, {name:tag.name, slug:tag.slug, count:1})
  }
  return [...tags.values()]
}
