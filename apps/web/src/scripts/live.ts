import { revealCountry } from '../lib/greeting-transition.mjs'
import { visitorDetails } from '../lib/live-data.mjs'
import { fetchVisitor } from '../lib/visitor-probe.mjs'
import { refreshGuestbook, initGuestbookForm } from '../lib/guestbook-client.mjs'
import { createPageScope } from '../lib/page-lifecycle.mjs'

export function initLive(scope: ReturnType<typeof createPageScope>) {
  const fetchPage: typeof fetch = (url, options = {}) => fetch(url, {
    ...options,
    signal: AbortSignal.any([scope.signal, options.signal || AbortSignal.timeout(8000)]),
  })
  async function get(path: string) {
    const response = await fetchPage(`/api/site/${path}`, {cache:'no-store'})
    if (!response.ok) throw new Error(String(response.status))
    const data = await response.json()
    scope.signal.throwIfAborted()
    return data
  }
  let visitorAttempts = 0
  async function visitor() {
    const hello = document.querySelector<HTMLElement>('[data-hero-hello]')
    if (!hello || document.body.dataset.visitorInfo === 'false' || scope.signal.aborted) return
    visitorAttempts++
    let located = false
    try {
      // 方案 B：探测目标固定为第三方 IPv6-only 端点，失败回退同源 /api/site/visitor。
      // 不再读取 config.visitor.v6，浏览器不再知道任何专用探测源站域名。
      const data = await fetchVisitor(fetchPage, undefined, scope.signal)
      scope.signal.throwIfAborted()
      located = data.geoStatus === 'ok' || data.geoStatus === 'internal'
      hello.title = visitorDetails(data)
      void revealCountry(hello, data, {signal:scope.signal, reduced:document.body.dataset.typewriter === 'false' || matchMedia('(prefers-reduced-motion: reduce)').matches})
      const output = document.querySelector<HTMLElement>('[data-visitor-output]')
      if (output) output.textContent = [visitorDetails(data),data.browser,data.os].filter(Boolean).join(' · ')
    } catch { if (!scope.signal.aborted) hello.title = '位置服务暂不可用，使用默认问候。' }
    finally {
      // A slow first mobile request must not freeze “远方” for the whole visit.
      // One bounded retry, cancelled automatically when navigating away.
      if (!located && visitorAttempts < 2 && !scope.signal.aborted) scope.timeout(() => { void visitor() }, 12000)
    }
  }
  let refreshingGuestbook = false
  async function guestbook() {
    if (refreshingGuestbook || scope.signal.aborted) return
    refreshingGuestbook = true
    try { await refreshGuestbook(document, fetchPage, {signal:scope.signal}) }
    finally { refreshingGuestbook = false }
  }
  const form = document.querySelector<HTMLFormElement>('[data-guestbook]')
  if (form) void initGuestbookForm(form, fetchPage, {signal:scope.signal})
  void visitor(); void guestbook()
  scope.listen(document, 'guestbook:refresh', guestbook)
  scope.listen(window, 'focus', guestbook)
  scope.listen(window, 'pageshow', guestbook)
  scope.listen(document, 'visibilitychange', () => { if (!document.hidden) void guestbook() })
  scope.interval(() => { if (!document.hidden) void guestbook() }, 15000)
}
