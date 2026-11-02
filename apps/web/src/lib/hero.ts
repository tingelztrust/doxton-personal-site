const DEFAULT_PLACE = '远方'
const DEFAULT_GREETING = '你好，{place}的朋友'

export function heroTitleLines(heading?: string | null, brand?: string | null): string[] {
  const raw = (heading || brand || '我的网站').replace(/\s+/g, ' ').trim()
  if (!raw) return ['我的','网站']
  if (raw.includes('\n')) return raw.split('\n').map((part) => part.trim()).filter(Boolean).slice(0, 4)
  if (raw.includes('/')) return raw.split('/').map((part) => part.trim()).filter(Boolean).slice(0, 4)
  const camel = raw.match(/[A-Z][a-z]+|[A-Z]+(?![a-z])/g)
  if (camel && camel.length >= 2) return [camel[0], camel.slice(1).join('')]
  return [raw]
}

export function heroGreeting(subtitle?: string | null, place = DEFAULT_PLACE) {
  const raw = (subtitle || DEFAULT_GREETING).trim() || DEFAULT_GREETING
  return {
    text: raw.replace(/\{place\}/g, place),
    place,
  }
}

export function heroHeadingLabel(lines: string[]) {
  return lines.join('')
}
