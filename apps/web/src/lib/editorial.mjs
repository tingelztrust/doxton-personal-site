const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
export function postDate(post) {
  const value = post.publishedAt || post.createdAt
  const date = value ? new Date(value) : null
  return date && Number.isFinite(date.getTime()) ? date : null
}
export function dateParts(post) {
  const date = postDate(post)
  if (!date) return { year: '未注明日期', month: '', day: '', label: '日期待定' }
  const parts = Object.fromEntries(calendar.formatToParts(date).map(p => [p.type,p.value]))
  return { ...parts, label: `${Number(parts.month)}月${Number(parts.day)}日` }
}
export function groupByYear(posts) {
  const sorted = [...posts].sort((a,b) => (postDate(b)?.getTime() ?? -Infinity) - (postDate(a)?.getTime() ?? -Infinity))
  const groups = new Map()
  for (const post of sorted) {
    const {year} = dateParts(post)
    if (!groups.has(year)) groups.set(year, {year,posts:[]})
    groups.get(year).posts.push(post)
  }
  return [...groups.values()]
}
export function visibleText(content) {
  const walk = (node,depth=0) => {
    if (!node || depth > 40) return ''
    if (typeof node.text === 'string') return node.text
    if (typeof node.fields?.code === 'string') return node.fields.code
    return (node.children || []).map(n => walk(n,depth+1)).join(' ')
  }
  return walk(content?.root)
}
export function readingStats(content) {
  const characters = [...visibleText(content).replace(/\s/g,'')].length
  return {characters,minutes:characters ? Math.max(1,Math.ceil(characters/400)) : 0}
}
export const normalizeSearch = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim()
export function searchText(post) {
  return normalizeSearch([post.title,post.excerpt,visibleText(post.content),...(post.categories||[]).map(c=>c.name),...(post.tags||[]).map(t=>t.name)].join(' '))
}
export function matchesPost(post,query='') {
  return searchText(post).includes(normalizeSearch(query))
}
