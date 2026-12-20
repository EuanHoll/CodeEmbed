// Pointer capture keeps a drag active even if it strays outside the gutter.
// Measure actual row bottoms because a single line can wrap onto several rows.
export function trackDrag(
  button: HTMLButtonElement, down: PointerEvent,
  preview: (line: number) => void, finish: (moved: boolean, cancelled: boolean) => void,
) {
  const pre = button.closest('pre')!
  const numbers = pre.querySelectorAll<HTMLButtonElement>('.ce-num')
  const listeners = new AbortController()
  const { signal } = listeners
  let last = Number(button.dataset.n)
  let moved = false
  let frame = 0
  let y = down.clientY

  function track() {
    const box = pre.getBoundingClientRect()
    const top = Math.max(box.top, 0)
    const bottom = Math.min(box.bottom, window.innerHeight)
    const step = y < top ? -12 : y > bottom ? 12 : 0
    const before = pre.scrollTop
    if (step) pre.scrollTop += step
    if (before !== pre.scrollTop) frame = requestAnimationFrame(track)

    const target = Math.max(top, Math.min(y, bottom - 1))
    let low = 0, high = numbers.length - 1
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (numbers[mid].getBoundingClientRect().bottom <= target) low = mid + 1
      else high = mid
    }
    const line = Number(numbers[low].dataset.n)
    if (line === last) return
    moved = true
    last = line
    preview(line)
  }

  function stop(cancelled: boolean) {
    listeners.abort()
    cancelAnimationFrame(frame)
    if (button.hasPointerCapture(down.pointerId)) button.releasePointerCapture(down.pointerId)
    finish(moved, cancelled)
  }
  button.setPointerCapture(down.pointerId)
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== down.pointerId) return
    cancelAnimationFrame(frame)
    y = event.clientY
    track()
  }, { signal })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    button.addEventListener(type, event => {
      if (event.pointerId === down.pointerId) stop(type !== 'pointerup')
    }, { signal })
  }
  return () => stop(true)
}
