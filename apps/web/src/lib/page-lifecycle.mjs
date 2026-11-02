// One scope per rendered page, deliberately separate from the persistent player.
export function createPageScope(host = window) {
  const controller = new AbortController()
  const cleanups = new Set()
  const cleanup = fn => {
    if (controller.signal.aborted) fn()
    else cleanups.add(fn)
    return fn
  }
  return {
    signal: controller.signal,
    cleanup,
    listen(target, event, callback, options) {
      if (!target || controller.signal.aborted) return
      target.addEventListener(event, callback, options)
      cleanup(() => target.removeEventListener(event, callback, options))
    },
    timeout(callback, delay) {
      if (controller.signal.aborted) return
      const cancel = () => host.clearTimeout(id)
      const id = host.setTimeout(() => {
        cleanups.delete(cancel)
        if (!controller.signal.aborted) callback()
      }, delay)
      cleanup(cancel)
      return id
    },
    interval(callback, delay) {
      if (controller.signal.aborted) return
      const id = host.setInterval(() => { if (!controller.signal.aborted) callback() }, delay)
      cleanup(() => host.clearInterval(id))
      return id
    },
    frame(callback) {
      if (controller.signal.aborted) return
      const cancel = () => host.cancelAnimationFrame(id)
      const id = host.requestAnimationFrame(() => {
        cleanups.delete(cancel)
        if (!controller.signal.aborted) callback()
      })
      cleanup(cancel)
      return id
    },
    dispose() {
      if (controller.signal.aborted) return
      controller.abort()
      for (const fn of cleanups) fn()
      cleanups.clear()
    },
  }
}
