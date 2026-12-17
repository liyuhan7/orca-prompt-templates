export interface TagMove {
  fromKey: string
  toKey: string
  position: 'before' | 'after'
  previous: string[]
}

export function bindTagReorder(
  list: HTMLElement,
  signal: AbortSignal,
  move: (m: TagMove, keyboard: boolean) => void | Promise<void>,
  canMove: () => boolean
): () => void {
  const doc = list.ownerDocument
  const win = doc.defaultView ?? window
  const buttons = () => [
    ...list.querySelectorAll<HTMLButtonElement>('button[data-template-tag]:not([data-template-tag=""])')
  ]
  const listen = (
    node: EventTarget,
    type: string,
    handler: EventListener,
    options: AddEventListenerOptions = {}
  ) => node.addEventListener(type, handler, { ...options, signal })

  let drag:
    | {
        button: HTMLButtonElement
        pointerId: number
        x: number
        y: number
        started: boolean
        buttons: HTMLButtonElement[]
        previous: string[]
      }
    | undefined
  let drop: { button: HTMLButtonElement; position: 'before' | 'after' } | undefined
  let hold = 0
  let reset = 0
  let skipClick = false

  function mark(next: { button: HTMLButtonElement; position: 'before' | 'after' } | undefined) {
    if (drop?.button === next?.button && drop?.position === next?.position) return
    drop?.button.removeAttribute('data-tag-drop')
    drop = next
    if (drop) drop.button.dataset.tagDrop = drop.position
  }

  function cancel() {
    win.clearTimeout(hold)
    hold = 0
    mark(undefined)
    if (!drag) return
    const { button, pointerId } = drag
    drag = undefined
    button.removeAttribute('data-dragging')
    if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId)
  }

  function locate(x: number, y: number) {
    if (!drag) return
    const bounds = list.getBoundingClientRect()
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
      mark(undefined)
      return
    }
    let target: HTMLButtonElement | undefined
    let distance = Infinity
    for (const button of drag.buttons) {
      const box = button.getBoundingClientRect()
      const dx = Math.max(box.left - x, 0, x - box.right)
      const dy = Math.max(box.top - y, 0, y - box.bottom)
      if (dx * dx + dy * dy < distance) {
        target = button
        distance = dx * dx + dy * dy
      }
    }
    if (!target || target === drag.button) {
      mark(undefined)
      return
    }
    const box = target.getBoundingClientRect()
    const position: 'before' | 'after' = x < box.left + box.width / 2 ? 'before' : 'after'
    const from = drag.buttons.indexOf(drag.button)
    const to = drag.buttons.indexOf(target)
    mark(from === to + (position === 'before' ? -1 : 1) ? undefined : { button: target, position })
  }

  listen(list, 'pointerdown', (e) => {
    const event = e as PointerEvent
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      'button[data-template-tag]:not([data-template-tag=""])'
    )
    if (drag || !button || !canMove() || !event.isPrimary || event.button !== 0 || buttons().length < 2) {
      return
    }
    win.clearTimeout(reset)
    skipClick = false
    const all = buttons()
    drag = {
      button,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      started: false,
      buttons: all,
      previous: all.map((item) => item.dataset.templateTag ?? '')
    }
    hold = win.setTimeout(() => {
      hold = 0
      if (!drag || !button.isConnected || !canMove()) {
        cancel()
        return
      }
      drag.started = true
      skipClick = true
      button.dataset.dragging = ''
      button.focus({ preventScroll: true })
      button.setPointerCapture(drag.pointerId)
    }, 350)
  })

  listen(
    doc,
    'pointermove',
    (e) => {
      const event = e as PointerEvent
      if (drag?.pointerId !== event.pointerId) return
      if (!drag.started) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) cancel()
        return
      }
      if (event.cancelable) event.preventDefault()
      locate(event.clientX, event.clientY)
    },
    { passive: false }
  )

  listen(
    doc,
    'touchmove',
    (event) => {
      if (drag?.started && event.cancelable) event.preventDefault()
    },
    { passive: false }
  )

  listen(doc, 'pointerup', (e) => {
    const event = e as PointerEvent
    if (drag?.pointerId === event.pointerId) {
      if (drag.started) locate(event.clientX, event.clientY)
      const current = drag
      const target = drop
      cancel()
      if (current.started && target) {
        void move(
          {
            fromKey: current.button.dataset.templateTag ?? '',
            toKey: target.button.dataset.templateTag ?? '',
            position: target.position,
            previous: current.previous
          },
          false
        )
      }
    }
    if (skipClick) reset = win.setTimeout(() => { skipClick = false }, 0)
  })

  for (const type of ['pointercancel', 'lostpointercapture']) {
    listen(doc, type, (e) => {
      if (drag?.pointerId === (e as PointerEvent).pointerId) {
        cancel()
        skipClick = false
      }
    })
  }

  listen(
    list,
    'click',
    (event) => {
      if (!skipClick) return
      event.preventDefault()
      event.stopImmediatePropagation()
      skipClick = false
    },
    { capture: true }
  )

  listen(list, 'contextmenu', (event) => {
    if ((event.target as Element | null)?.closest('button[data-template-tag]:not([data-template-tag=""])')) {
      event.preventDefault()
    }
  })

  listen(doc, 'keydown', (e) => {
    const event = e as KeyboardEvent
    if (drag && event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  })

  listen(list, 'keydown', (e) => {
    const event = e as KeyboardEvent
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
      'button[data-template-tag]:not([data-template-tag=""])'
    )
    if (
      !button ||
      !canMove() ||
      event.isComposing ||
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !['ArrowLeft', 'ArrowRight'].includes(event.key)
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const all = buttons()
    const index = all.indexOf(button)
    const before = event.key === 'ArrowLeft'
    const target = all[index + (before ? -1 : 1)]
    if (target) {
      void move(
        {
          fromKey: button.dataset.templateTag ?? '',
          toKey: target.dataset.templateTag ?? '',
          position: before ? 'before' : 'after',
          previous: all.map((item) => item.dataset.templateTag ?? '')
        },
        true
      )
    }
  })

  signal.addEventListener(
    'abort',
    () => {
      cancel()
      win.clearTimeout(reset)
      skipClick = false
    },
    { once: true }
  )

  return cancel
}
