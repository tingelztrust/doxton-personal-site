const ORIGIN = (import.meta.env.PAYLOAD_URL || process.env.PAYLOAD_URL || '').replace(/\/$/, '')

export function payloadOrigin(): string {
  if (!ORIGIN) throw new Error('缺少环境变量 PAYLOAD_URL')
  return ORIGIN
}

async function getJSON<T>(path: string): Promise<T> {
  const url = `${payloadOrigin()}${path}`
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Payload ${res.status} ${url}`)
  return res.json() as Promise<T>
}

type Page<T> = { docs: T[]; hasNextPage: boolean; totalDocs: number }

export async function listPublished<T>(collection: string, extra = ''): Promise<T[]> {
  const docs: T[] = []
  let page = 1
  for (;;) {
    const join = extra.startsWith('&') || extra === '' ? extra : `&${extra}`
    const data = await getJSON<Page<T>>(
      `/api/${collection}?limit=100&page=${page}&depth=2&where[_status][equals]=published${join}`,
    )
    docs.push(...data.docs)
    if (!data.hasNextPage) break
    page += 1
    if (page > 50) break
  }
  return docs
}

export async function listPublic<T>(collection: string, extra = ''): Promise<T[]> {
  const docs: T[] = []
  let page = 1
  for (;;) {
    const join = extra.startsWith('&') || extra === '' ? extra : `&${extra}`
    const data = await getJSON<Page<T>>(`/api/${collection}?limit=100&page=${page}&depth=2${join}`)
    docs.push(...data.docs)
    if (!data.hasNextPage) break
    page += 1
    if (page > 50) break
  }
  return docs
}

export async function getGlobal<T>(slug: string): Promise<T> {
  return getJSON<T>(`/api/globals/${slug}?depth=2`)
}

export async function getGlobalMaybe<T>(slug: string): Promise<T | null> {
  try { return await getGlobal<T>(slug) } catch { return null }
}

export async function getGuestbookPublic(): Promise<{ id: string | number; name: string; message: string; createdAt: string }[]> {
  const data = await getJSON<{ docs: { id: string | number; name: string; message: string; createdAt: string }[] }>(
    '/api/guestbook/public',
  )
  return data.docs || []
}

export type Media = {
  id?: string | number
  url?: string | null
  filename?: string | null
  alt?: string | null
  title?: string | null
  caption?: string | null
  width?: number | null
  height?: number | null
  mimeType?: string | null
  visibility?: string | null
}

export function mediaURL(media: Media | string | number | null | undefined): string | null {
  if (!media || typeof media !== 'object') return null
  if (media.visibility && media.visibility !== 'public') return null
  // Uploaded assets always pass through the public, same-origin media gate.
  if (media.filename) return `/api/site/media/${encodeURIComponent(media.filename)}`
  if (media.url) {
    try {
      const url = new URL(media.url, 'https://placeholder.invalid')
      const match = url.pathname.match(/^\/api\/media\/file\/(.+)$/)
      if (match) return `/api/site/media/${match[1]}`
      return url.protocol === 'https:' ? media.url : null
    } catch { return null }
  }
  return null
}

export type Post = {
  id: number
  title: string
  slug: string
  excerpt?: string | null
  content?: unknown
  cover?: Media | null
  categories?: { id: number; name: string; slug: string }[] | null
  tags?: { id: number; name: string; slug: string }[] | null
  relatedPosts?: { id: number; title: string; slug: string; excerpt?: string | null }[] | null
  featuredOrder?: number | null
  featured?: boolean | null
  series?: string | null
  seo?: { title?: string | null; description?: string | null } | null
  publishedAt?: string | null
  updatedAt?: string | null
  createdAt?: string | null
}


export type Moment = {
  id: number
  title?: string | null
  content: string
  images?: Media[] | null
  tags?: { name: string; slug: string }[] | null
  pinned?: boolean | null
  publishedAt?: string | null
}


export type PageDoc = {
  id: number
  title: string
  slug: string
  excerpt?: string | null
  content?: unknown
  seo?: { title?: string | null; description?: string | null; image?: Media | null } | null
  publishedAt?: string | null
  updatedAt?: string | null
}

export type Track = {
  id: number
  title: string
  artist: string
  album: string | null
  cover?: Media | null
  audio?: Media | null
  audioURL?: string | null
  lyrics?: string | null
  playlist?: string | null
  order?: number | null
}


export type SiteSettings = {
  headerTitle?: string | null
  brand?: string | null
  tagline?: string | null
  description?: string | null
  logo?: Media | null
  favicon?: Media | null
  navigation?: any[] | null
  sidebar?: Record<string,boolean> | null
  sidebarOrder?: {kind:string}[] | null
  sidebarLinks?: { label: string; url: string; enabled?: boolean }[] | null
  footerText?: string | null
  footerLinks?: { label: string; url: string; enabled?: boolean }[] | null
  socialLinks?: { platform?: string; url: string; label: string; icon?: string | null; description?: string | null; avatar?: Media | null }[] | null
  features?: { music?: boolean | null; guestbook?: boolean | null; poem?: boolean | null; visitorInfo?: boolean | null } | null
  seo?: { title?: string | null; description?: string | null; siteURL?: string | null; image?: Media | null } | null
}


export type Homepage = {
  appearance?: { heroVisual?: 'image' | 'none' | null; typewriter?: boolean | null } | null
  heading?: string | null
  subtitle?: string | null
  introduction?: string | null
  portrait?: Media | null
  hero?: Media | null
  featuredPostsCount?: number | null
  quote?: {line1?:string;line2?:string;source?:string} | null
  recentPostsCount?: number | null
  recentMomentsCount?: number | null
  modules?: { kind: string; title?:string; enabled?: boolean }[] | null
}
