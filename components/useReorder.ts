import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"

import { move, nearest } from "~lib/reorder"

type Drag = {
  id: string
  pointerId: number
  x0: number // pointer at press
  y0: number
  x: number // pointer now
  y: number
  active: boolean // moved past the click threshold
  order: string[] // preview order while dragging
  slots: { x: number; y: number }[] // slot centres at drag start (the layout keeps them while items swap)
  left0: number // dragged item's layout position at drag start
  top0: number
}

const THRESHOLD = 4 // px of movement before a press becomes a drag; less is a click
const SLIDE = "transform 180ms ease-out" // reduced motion turns this off in style.css

/**
 * Reorder the `<li data-id>` items of a list by dragging (pointer events) or Alt+Left/Right.
 * Other items slide aside; Escape or a drop outside the list cancels.
 */
export function useReorder(listRef: RefObject<HTMLElement>, ids: string[], onReorder: (ids: string[]) => void) {
  const [preview, setPreview] = useState<string[] | null>(null)
  const drag = useRef<Drag | null>(null)
  const before = useRef<Map<string, DOMRect> | null>(null) // positions before a reorder, to slide from
  const focusId = useRef<string | null>(null)
  const suppressClick = useRef(false)
  const stopListening = useRef<(() => void) | null>(null)

  const items = () => [...(listRef.current?.querySelectorAll<HTMLElement>(":scope > li[data-id]") ?? [])]
  const item = (id: string) => items().find((li) => li.dataset.id === id)
  const snapshot = () => {
    before.current = new Map(items().map((li) => [li.dataset.id!, li.getBoundingClientRect()]))
  }

  // The dragged item sits in its preview slot; shift it so it stays under the pointer.
  const follow = (d: Drag) => {
    const li = item(d.id)
    if (!li) return
    li.style.transition = "none"
    li.style.transform = `translate(${d.x - d.x0 - (li.offsetLeft - d.left0)}px, ${d.y - d.y0 - (li.offsetTop - d.top0)}px)`
  }

  // After each reorder: slide every item from where it was to its new place (FLIP).
  useLayoutEffect(() => {
    const old = before.current
    before.current = null
    const d = drag.current
    if (old) {
      for (const li of items()) {
        if (d?.active && li.dataset.id === d.id) continue
        const o = old.get(li.dataset.id!)
        if (!o) continue
        li.style.transition = "none"
        li.style.transform = ""
        const n = li.getBoundingClientRect()
        const dx = o.x + o.width / 2 - (n.x + n.width / 2)
        const dy = o.y + o.height / 2 - (n.y + n.height / 2)
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
        li.style.transform = `translate(${dx}px, ${dy}px)`
        li.getBoundingClientRect() // commit the start position before animating
        li.style.transition = SLIDE
        li.style.transform = ""
      }
    }
    if (d?.active) follow(d)
    if (focusId.current) {
      item(focusId.current)?.querySelector<HTMLElement>(".tile-link")?.focus()
      focusId.current = null
    }
  })

  const finish = (commit: boolean) => {
    const d = drag.current
    drag.current = null
    stopListening.current?.()
    stopListening.current = null
    if (!d?.active) return
    suppressClick.current = true // the click that ends a drag must not open the link
    snapshot()
    setPreview(null)
    if (commit && d.order.join() !== ids.join()) onReorder(d.order)
  }

  // Escape cancels a drag in progress.
  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      finish(false)
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [preview])

  // While pressed, follow the pointer on the whole window: the dragged item moves around the DOM
  // as the order changes, which would drop pointer capture set on it.
  const listen = (id: string) => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointerId) return
      d.x = e.clientX
      d.y = e.clientY
      if (!d.active) {
        if (Math.hypot(d.x - d.x0, d.y - d.y0) < THRESHOLD) return
        const li = item(id)!
        d.slots = items().map((l) => {
          const r = l.getBoundingClientRect()
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        })
        d.left0 = li.offsetLeft
        d.top0 = li.offsetTop
        d.active = true
        setPreview(d.order)
      }
      e.preventDefault() // no text selection or scrolling while dragging
      const start = d.slots[ids.indexOf(id)]
      const from = d.order.indexOf(id)
      const to = nearest(d.slots, start.x + d.x - d.x0, start.y + d.y - d.y0)
      if (to === from) return follow(d)
      snapshot()
      d.order = move(d.order, from, to)
      setPreview(d.order)
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== drag.current?.pointerId) return
      // Dropped outside the row (with a little slack): cancel.
      const r = listRef.current!.getBoundingClientRect()
      finish(e.clientX > r.left - 24 && e.clientX < r.right + 24 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24)
    }
    const onCancel = () => finish(false)
    addEventListener("pointermove", onMove)
    addEventListener("pointerup", onUp)
    addEventListener("pointercancel", onCancel)
    stopListening.current = () => {
      removeEventListener("pointermove", onMove)
      removeEventListener("pointerup", onUp)
      removeEventListener("pointercancel", onCancel)
    }
  }

  const bind = (id: string) => ({
    draggable: false,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || drag.current) return
      suppressClick.current = false
      const { clientX: x, clientY: y, pointerId } = e
      drag.current = { id, pointerId, x0: x, y0: y, x, y, active: false, order: ids, slots: [], left0: 0, top0: 0 }
      listen(id)
    },
    onClick: (e: React.MouseEvent) => {
      if (!suppressClick.current) return
      suppressClick.current = false
      e.preventDefault()
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return
      e.preventDefault() // Alt+Left would otherwise go back in history
      const from = ids.indexOf(id)
      const to = from + (e.key === "ArrowLeft" ? -1 : 1)
      if (to < 0 || to >= ids.length) return
      snapshot()
      focusId.current = id
      onReorder(move(ids, from, to))
    }
  })

  return { order: preview ?? ids, dragging: preview ? drag.current?.id : undefined, bind }
}
