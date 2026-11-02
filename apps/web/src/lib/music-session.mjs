import { bindMusicPlayer, syncMusicLibrary } from './music-player.mjs'
import { createPageScope } from './page-lifecycle.mjs'

// Lifetime is the browser document, NOT an Astro page. A route change only
// reattaches its transient library; it never calls load(), play(), or pause().
export function createMusicSession(document, fetcher = globalThis.fetch) {
  let current
  const dispose = () => {
    if (!current) return
    current.scope.dispose()
    current.controller.destroy()
    current = undefined
  }
  return {
    dispose,
    detachLibrary() { current?.controller.attachLibrary(null) },
    mount() {
      const root = document.querySelector('[data-music-box]')
      if (current?.root !== root) dispose()
      if (!root) return
      if (!current) {
        const scope = createPageScope(document.defaultView)
        // A published snapshot is never authorization to play revoked media.
        const controller = bindMusicPlayer(root, [], null, { autoEntry: true })
        if (!controller) { scope.dispose(); return }
        current = { root, controller, scope }
        let pending = false
        const refresh = async () => {
          if (pending || scope.signal.aborted) return
          pending = true
          try {
            await syncMusicLibrary(controller, (url, options) => fetcher(url, {
              ...options, signal: AbortSignal.any([scope.signal, options.signal]),
            }))
            if (scope.signal.aborted) return
            root.removeAttribute('data-music-stale')
            const notice = root.querySelector('[data-music-sync]')
            if (notice) notice.textContent = ''
            // updateTracks makes the single entry autoplay attempt.
          } catch {
            if (scope.signal.aborted) return
            root.setAttribute('data-music-stale', '')
            const notice = root.querySelector('[data-music-sync]')
            if (notice) notice.textContent = '音乐库暂时无法更新，请稍后重试。'
          } finally { pending = false }
        }
        void refresh()
        scope.interval(() => { if (!document.hidden) void refresh() }, 15000)
        scope.listen(document, 'visibilitychange', () => { if (!document.hidden) void refresh() })
      }
      current.controller.attachLibrary(document.querySelector('[data-music-library]'))
      return current.controller
    },
  }
}
