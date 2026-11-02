import { timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import type { Endpoint, Payload } from 'payload'
import {
  aiConfig,
  turnstileConfig,
  GuestbookError,
  parseSubmission,
  submitGuestbook,
} from '../lib/guestbook'

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
// These server-only calls deliberately override collection access. No client data becomes options.
export function storeFor(payload: Payload) {
  return {
    async claim(key: string, expiresAt: string) {
      try {
        // Delete by expiry predicate, never by a stale previously-read ID.
        // Concurrent requests still arbitrate through the database UNIQUE key.
        await payload.delete({
          collection: 'guestbook-limits' as never,
          overrideAccess: true,
          where: { expiresAt: { less_than_equal: new Date().toISOString() } },
        })
        await payload.create({
          collection: 'guestbook-limits' as never,
          overrideAccess: true,
          data: { key, expiresAt } as never,
        })
        return true
      } catch {
        // A uniqueness conflict OR database failure denies the claim, never grants it.
        return false
      }
    },
    async create(data: { name: string; message: string; ip: string; status: string; errorCode?: string }) {
      const doc = await payload.create({
        collection: 'guestbook' as never,
        overrideAccess: true,
        data: data as never,
      })
      return (doc as unknown as { id: string | number }).id
    },
    async update(id: string | number, data: { status: string; errorCode?: string }) {
      await payload.update({
        collection: 'guestbook' as never,
        id,
        overrideAccess: true,
        data: data as never,
      })
    },
  }
}
export const guestbookEndpoints: Endpoint[] = [
  {
    path: '/guestbook/submit',
    method: 'post',
    handler: async (req) => {
      try {
        const expected = Buffer.from(process.env.GUESTBOOK_INTERNAL_KEY || '')
        const supplied = Buffer.from(req.headers.get('X-Guestbook-Key') || '')
        const ip = req.headers.get('X-Guestbook-IP') || ''
        if (!expected.length || supplied.length !== expected.length || !timingSafeEqual(expected, supplied) || !isIP(ip) || ip.includes('%'))
          throw new GuestbookError(403)
        if (!process.env.PAYLOAD_SECRET) throw new GuestbookError(503)
        const input = await parseSubmission(req)
        const canonicalIP = isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname.slice(1, -1) : ip
        const result = await submitGuestbook({...input, ip: canonicalIP}, {...storeFor(req.payload),create:async(data)=>storeFor(req.payload).create({...data,place:decodeURIComponent(req.headers.get('X-Guestbook-Place')||'').slice(0,80)} as any)}, process.env)
        return json(result, 202)
      } catch (error) {
        const status = error instanceof GuestbookError ? error.status : 503
        return json(
          {
            error:
              status === 400 || status === 422
                ? 'invalid_request'
                : status === 403
                  ? 'forbidden'
                : status === 413
                  ? 'request_too_large'
                  : status === 429
                    ? 'try_later'
                    : 'unavailable',
          },
          status,
        )
      }
    },
  },
  {
    path: '/guestbook/public',
    method: 'get',
    handler: async (req) => {
      try {
        const result = await req.payload.find({
          collection: 'guestbook' as never,
          overrideAccess: true,
          depth: 0,
          limit: 50,
          sort: ['-pinned','-featured','-createdAt'],
          where: { status: { equals: 'approved' } },
          select: { name: true, message: true, place: true, pinned:true, featured:true, createdAt: true } as never,
        })
        return json({
          docs: result.docs.map((row) => {
            const doc = row as unknown as {
              id: string | number
              name: string
              message: string
              pinned?: boolean
              featured?: boolean
              place?: string
              createdAt: string
            }
            return { ...(doc.pinned===true?{pinned:true}:{}),...(doc.featured===true?{featured:true}:{}),id: doc.id, name: doc.name, message: doc.message, place: doc.place || null, createdAt: doc.createdAt }
          }),
        })
      } catch {
        return json({ error: 'unavailable' }, 503)
      }
    },
  },
  {
    path: '/guestbook/health',
    method: 'get',
    handler: async (req) => {
      if (req.user?.collection !== 'users') return json({ error: 'forbidden' }, 403)
      const configured = Boolean(process.env.PAYLOAD_SECRET && process.env.GUESTBOOK_INTERNAL_KEY)
      let aiConfigured = false
      let turnstileEnabled = false
      try { aiConfig(process.env); aiConfigured = true } catch { /* manual fallback */ }
      try { turnstileConfig(process.env); turnstileEnabled = true } catch { /* optional */ }
      return json(
        { configured, aiConfigured, turnstileEnabled, mode: aiConfigured ? 'ai-with-manual-fallback' : 'manual-fallback', liveProviderVerified: false },
        configured ? 200 : 503,
      )
    },
  },
]
