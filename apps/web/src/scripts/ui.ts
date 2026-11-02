import { initLive } from './live'
import { createPageScope } from '../lib/page-lifecycle.mjs'
import { safeURL, escapeHTML } from '../lib/live-data.mjs'
import { createMusicSession } from '../lib/music-session.mjs'
import { initEditorial, initReading, initMobileGuide, initPlayerDock } from '../lib/editorial-client.mjs'

const musicSession = createMusicSession(document)

type PageScope = ReturnType<typeof createPageScope>

function theme(scope: PageScope) {
  const btn = document.querySelector('[data-theme-toggle]')
  scope.listen(btn, 'click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem('tt-theme', next) } catch {}


    typeHero(scope)
  })
}

function search(scope: PageScope) {
  const overlay = document.querySelector('[data-search-overlay]')
  const input = document.querySelector<HTMLInputElement>('[data-search-input]')
  const results = document.querySelector('[data-search-results]')
  const open = () => { overlay?.classList.add('open'); input?.focus() }
  const close = () => overlay?.classList.remove('open')
  scope.listen(document.querySelector('[data-search-open]'), 'click', open)
  scope.listen(overlay, 'click', (e: MouseEvent) => { if (e.target === overlay) close() })
  scope.listen(document, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open() }
  })
  let index: { title: string; href: string; kind: string; text: string }[] = []
  let loading = true, failed = false
  results?.setAttribute('aria-live', 'polite')
  const render = () => {
    const q = input!.value.trim().toLowerCase()
    if (!results) return
    if (q.length < 1) { results.innerHTML = ''; return }
    if (loading) { results.innerHTML = '<p class="empty">正在加载搜索索引…</p>'; return }
    if (failed) { results.innerHTML = '<p class="empty">搜索暂不可用，请刷新页面后重试。</p>'; return }
    const hits = index.filter((item) => (item.title + item.text).toLowerCase().includes(q)).slice(0, 12)
    results.innerHTML = hits.length
      ? hits.map((h) => `<a href="${escapeHTML(safeURL(h.href) || '#')}" style="display:block;padding:.55rem 0;border-top:1px solid var(--line)"><span class="kicker">${escapeHTML(h.kind)}</span><br>${escapeHTML(h.title)}</a>`).join('')
      : '<p class="empty">没有匹配的公开内容。</p>'
  }
  scope.listen(input, 'input', render)
  fetch('/search-index.json', { signal: scope.signal }).then(r => {
    if (!r.ok) throw new Error('Search index unavailable')
    return r.json()
  }).then(data => {
    if (scope.signal.aborted) return
    if (!Array.isArray(data)) throw new Error('Invalid search index')
    index = data.filter(item => item && ['title','href','kind','text'].every(key => typeof item[key] === 'string') && safeURL(item.href))
    loading = false
    render()
  }).catch(() => { if (!scope.signal.aborted) { loading = false; failed = true; render() } })
}

function lightbox(scope: PageScope) {
  const box = document.createElement('div')
  box.className = 'lightbox'
  box.innerHTML = '<img alt="">'
  document.body.appendChild(box)
  scope.cleanup(() => box.remove())
  const img = box.querySelector('img')!
  document.querySelectorAll('.prose img, .album-grid img').forEach((el) => {
    scope.listen(el, 'click', () => {
      img.src = (el as HTMLImageElement).src
      img.alt = (el as HTMLImageElement).alt
      box.classList.add('open')
    })
  })
  const hide = () => box.classList.remove('open')
  scope.listen(box, 'click', hide)
  scope.listen(document, 'keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') hide() })
}

function copyCode(scope: PageScope) {
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    scope.listen(btn, 'click', async () => {
      const pre = btn.parentElement?.querySelector('code')
      if (!pre) return
      try {
        await navigator.clipboard.writeText(pre.textContent || '')
        if (!scope.signal.aborted) btn.textContent = '已复制'
      } catch { if (!scope.signal.aborted) btn.textContent = '复制失败，请手动复制' }
    })
  })
}

function progress(scope: PageScope) {
  const bar = document.querySelector<HTMLElement>('.progress')
  if (!bar) return
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight
    bar.style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`
  }
  scope.listen(window, 'scroll', onScroll, { passive: true })
  onScroll()
}



function mega(scope: PageScope) {
  const head = document.querySelector('[data-masthead]')
  const veil = document.querySelector<HTMLElement>('[data-nav-veil]')
  const panel = document.querySelector('[data-mega]')
  const triggers = [...document.querySelectorAll('[data-mega-trigger]')]
  const toggle = document.querySelector('[data-nav-toggle]')
  const desktop = () => matchMedia('(hover: hover) and (pointer: fine) and (min-width: 861px)').matches
  let timer = 0
  const close = () => {
    head?.classList.remove('mega-open', 'menu-open')
    if (veil) veil.hidden = true
    toggle?.setAttribute('aria-expanded', 'false')
  }
  const open = () => {
    head?.classList.add('mega-open')
    if (desktop() && veil) veil.hidden = false
  }
  const linger = () => { if (desktop()) { clearTimeout(timer); open() } }
  const leave = () => { if (desktop()) { clearTimeout(timer); timer = scope.timeout(close, 90) } }
  triggers.forEach((el) => {
    scope.listen(el, 'mouseenter', linger)
    scope.listen(el, 'mouseleave', leave)
  })
  scope.listen(panel, 'mouseenter', linger)
  scope.listen(panel, 'mouseleave', leave)
  scope.listen(veil, 'click', close)
  scope.listen(toggle, 'click', () => {
    const openMenu = !head?.classList.contains('menu-open')
    if (!openMenu) close()
    else {
      head?.classList.add('menu-open', 'mega-open')
      toggle?.setAttribute('aria-expanded', 'true')
    }
  })
  scope.listen(document, 'keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') close() })
}

let heroTypeGen = 0

function poemSourceText(poem: { source?: string; dynasty?: string; author?: string; title?: string }) {
  if (poem.source) return `—— ${poem.source}`
  return `—— ${[poem.dynasty, poem.author].filter(Boolean).join('·')}${poem.title ? `《${poem.title}》` : ''}`
}

function typeHero(scope: PageScope) {
  const lines = [...document.querySelectorAll<HTMLElement>('[data-hero-type-line]')]
  const hello = document.querySelector<HTMLElement>('[data-hero-hello]')
  const poems = [...document.querySelectorAll<HTMLElement>('[data-hero-poem-type]')]
  const gen = ++heroTypeGen
  const later = (fn: () => void, ms: number) => scope.timeout(() => {
    if (gen === heroTypeGen) fn()
  }, ms)
  const geoHello = () => {
    if (!hello) return ''
    const place = hello.dataset.place || '远方'
    const typed = hello.dataset.text || ''
    if (!place || !typed.includes(place)) return escapeHTML(typed)
    return escapeHTML(typed).replace(escapeHTML(place), `<span data-geo-name>${escapeHTML(place)}</span>`)
  }
  const finish = (el: HTMLElement | null) => {
    if (!el) return
    el.textContent = el.dataset.text || ''
    el.classList.remove('typing')
  }
  if (document.body.dataset.typewriter === 'false' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lines.forEach(finish)
    poems.forEach(finish)
    if (hello) {
      hello.classList.remove('typing')
      hello.innerHTML = geoHello()
      hello.dataset.greetingReady = 'true'
    }
    return
  }

  const delay = 280
  const helloPace = 128
  const helloText = hello?.dataset.text || ''
  const helloChars = [...helloText]
  const titleUnits: { el: HTMLElement; slice: string }[] = []
  lines.forEach((el) => {
    const chars = [...(el.dataset.text || '')]
    chars.forEach((_, i) => {
      titleUnits.push({ el, slice: chars.slice(0, i + 1).join('') })
    })
  })
  const poemRuns = poems
    .map((el) => ({ el, chars: [...(el.dataset.text || '')] }))
    .filter((run) => run.chars.length > 0)
  const helloSteps = Math.max(helloChars.length - 1, 0)
  const titleSteps = Math.max(titleUnits.length - 1, 0)
  const poemSteps = Math.max(0, ...poemRuns.map((run) => run.chars.length - 1))
  const duration = Math.max(helloSteps * helloPace, 720)
  const titlePace = titleSteps > 0 ? duration / titleSteps : helloPace
  const poemPaces = poemRuns.map((run) => {
    const steps = Math.max(run.chars.length - 1, 1)
    return duration / steps
  })

  lines.forEach((el) => {
    el.textContent = ''
    el.classList.remove('typing')
  })
  poems.forEach((el) => {
    el.textContent = ''
    el.classList.remove('typing')
  })
  if (hello) {
    hello.textContent = ''
    hello.classList.add('typing')
  }

  const hideCarets = () => {
    lines.forEach((el) => el.classList.remove('typing'))
    poems.forEach((el) => el.classList.remove('typing'))
    if (hello) {
      hello.classList.remove('typing')
      hello.innerHTML = geoHello()
      hello.dataset.greetingReady = 'true'
    }
  }

  later(() => {
    let t = 0
    const stepTitle = () => {
      const unit = titleUnits[t]
      if (!unit) return
      lines.forEach((line) => line.classList.toggle('typing', line === unit.el))
      unit.el.textContent = unit.slice
      t += 1
      if (t < titleUnits.length) later(stepTitle, titlePace)
    }
    let h = 0
    const helloTick = helloSteps > 0 ? duration / helloSteps : helloPace
    const stepHello = () => {
      if (!hello) return
      h += 1
      hello.textContent = helloChars.slice(0, h).join('')
      if (h < helloChars.length) later(stepHello, helloTick)
    }
    poemRuns.forEach((run, index) => {
      let i = 0
      const step = () => {
        i += 1
        run.el.classList.add('typing')
        run.el.textContent = run.chars.slice(0, i).join('')
        if (i < run.chars.length) later(step, poemPaces[index])
      }
      step()
    })
    stepTitle()
    stepHello()
    later(hideCarets, duration + 400)
  }, delay)
}

function paintPoem(poem: { line1?: string; line2?: string; source?: string; dynasty?: string; author?: string; title?: string }) {
  if (!poem.line1 || !poem.line2) return
  const spans = [...document.querySelectorAll<HTMLElement>('[data-hero-poem-type]')]
  const texts = [poem.line1.trim(), poem.line2.trim(), poemSourceText(poem)]
  if (spans.length < 3) return
  const typing = spans.some((el) => el.classList.contains('typing'))
  texts.forEach((text, i) => {
    spans[i].dataset.text = text
    if (!typing) spans[i].textContent = text
  })
}

function poem(scope: PageScope) {
  if (!document.querySelector('[data-hero-poem]') || document.body.dataset.poem === 'false') return
  const urls = ['/api/site/poem']
  const load = async () => {
    for (const url of urls) {
      try {
        const glue = url.includes('?') ? '&' : '?'
        const response = await fetch(`${url}${glue}t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.any([scope.signal, AbortSignal.timeout(6000)]) })
        if (!response.ok) continue
        const data = await response.json()
        if (!scope.signal.aborted && data?.line1 && data?.line2) {
          paintPoem(data)
          return
        }
      } catch {
        /* try next origin */
      }
    }
  }
  load()
}

let page: PageScope | undefined
function initPage() {
  page?.dispose()
  const scope = page = createPageScope()
  theme(scope); search(scope); lightbox(scope); copyCode(scope); progress(scope)
  hero(scope); typeHero(scope); musicSession.mount(); mega(scope); poem(scope); initLive(scope)
  initEditorial(scope); initReading(scope); initMobileGuide(scope); initPlayerDock(scope)
}
document.addEventListener('astro:before-swap', () => {
  page?.dispose()
  heroTypeGen++
  musicSession.detachLibrary()
})
document.addEventListener('astro:after-swap', () => {
  // The router replaces <html> attributes; apply the preference before paint.
  try {
    const saved = localStorage.getItem('tt-theme')
    document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  } catch {}
})
document.addEventListener('astro:page-load', initPage)
