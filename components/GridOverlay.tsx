// Dev-only alignment overlay, shown with ?grid=1 (never bundled in production, see newtab.tsx).
// Draws the 32px icon keyline, each logo's ink box, a crosshair at each optical centre, the clock's centre line,
// and the radii of nested corner pairs.
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"

const PAIRS: [outer: string, inner: string, pseudo?: string][] = [
  [".panel", ".close"],
  [".menu", ".menu button"],
  [".segmented", ".segmented button[aria-checked=true]"],
  [".switch", ".switch", "::after"],
  [".tile", ".plate"],
  [".item", ".more"]
]

// Computed radius in px; a percentage is resolved against the element's width.
const px = (v: string, width: number) => Math.round((v.endsWith("%") ? (parseFloat(v) / 100) * width : parseFloat(v)) * 10) / 10

export default function GridOverlay() {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 250)
    return () => clearInterval(id)
  }, [])

  // An open modal <dialog> sits in the top layer, above anything else, so draw inside it instead.
  const host = document.querySelector<HTMLDialogElement>("dialog[open]")
  const root: ParentNode = host ?? document
  const o = host ? host.getBoundingClientRect() : { x: 0, y: 0 }
  const dx = host ? -o.x - host.clientLeft + host.scrollLeft : 0
  const dy = host ? -o.y - host.clientTop + host.scrollTop : 0
  const box = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { x: r.x + dx, y: r.y + dy, w: r.width, h: r.height }
  }

  const marks: JSX.Element[] = []
  const cross = (key: string, x: number, y: number, color: string) =>
    marks.push(<path key={key} d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`} stroke={color} strokeWidth={1} />)

  if (!host) {
    const time = document.querySelector(".time"), date = document.querySelector(".date")
    if (time) {
      const t = box(time), bottom = date ? box(date).y + box(date).h : t.y + t.h
      marks.push(<line key="clock" x1={innerWidth / 2} x2={innerWidth / 2} y1={t.y - 16} y2={bottom + 16} stroke="#22d3ee" strokeDasharray="4 3" />)
    }
    document.querySelectorAll(".tile").forEach((tile, i) => {
      const t = box(tile), cx = t.x + t.w / 2, cy = t.y + t.h / 2
      marks.push(<rect key={`k${i}`} x={cx - t.w / 4} y={cy - t.w / 4} width={t.w / 2} height={t.w / 2} fill="none" stroke="#22d3ee" strokeWidth={0.75} />)
      // data-ink is in the logo's 64px design space; the image is scaled to the tile.
      const ink = tile.querySelector<HTMLElement>(".logo")?.dataset.ink?.split(" ").map((v) => (Number(v) * t.w) / 64)
      if (ink) marks.push(<rect key={`i${i}`} x={t.x + ink[0]} y={t.y + ink[1]} width={ink[2]} height={ink[3]} fill="none" stroke="#f472b6" strokeWidth={0.75} />)
      cross(`c${i}`, cx, cy, "#facc15")
    })
  }

  PAIRS.forEach(([outerSel, innerSel, pseudo], p) => {
    root.querySelectorAll(innerSel).forEach((inner, i) => {
      const outer = pseudo ? inner : inner.closest(outerSel)
      if (!outer || getComputedStyle(inner).opacity === "0") return
      const outerEl = outerSel === ".item" ? outer.querySelector(".tile")! : outer
      const innerStyle = getComputedStyle(inner, pseudo ?? null)
      const outerR = px(getComputedStyle(outerEl).borderTopLeftRadius, outerEl.getBoundingClientRect().width)
      const innerR = px(innerStyle.borderTopLeftRadius, parseFloat(innerStyle.width))
      const b = box(inner)
      // Right-aligned above the inner element, so labels stay inside a dialog's clip.
      marks.push(
        <text key={`r${p}-${i}`} x={b.x + b.w} y={b.y - 3} textAnchor="end" fill="#facc15" fontSize={10} fontFamily="monospace">
          {`${outerR} > ${innerR}`}
        </text>
      )
    })
  })

  return createPortal(
    <svg
      data-grid-overlay
      aria-hidden="true"
      style={{ position: host ? "absolute" : "fixed", inset: 0, width: "100%", height: host ? host.scrollHeight : "100%", pointerEvents: "none", zIndex: 2147483647, overflow: "visible" }}>
      {marks}
    </svg>,
    host ?? document.body
  )
}
