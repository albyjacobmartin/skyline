// Logo balance: rescale and recentre favicons so logos of different shapes carry equal visual weight on the tile.
import { useEffect, useState } from "react"

export const faviconUrl = (url: string) =>
  `${chrome.runtime.getURL("/_favicon/")}?pageUrl=${encodeURIComponent(url)}&size=64`

// Sizes below are design px on a 64px tile. The PNG is drawn for that tile and the page scales it to --tile,
// so on screen they shrink by --tile / 64 (0.75 at 48px).
const TILE = 64
const OUT = TILE * 2
const TARGET_AREA = 26 * 26 // design px² of ink
const MIN_SIDE = 20
const MAX_SIDE = 34
const PLATE = 38
const PLATE_PAD = 5

export type Analysis = {
  box: { x: number; y: number; w: number; h: number } | null // ink bounding box, source px (alpha > 16)
  fill: number // alpha-weighted coverage of the box, 0 to 1
  com: { x: number; y: number } // alpha-weighted centre of mass
  lum: number // alpha-weighted mean perceptual lightness (CIE L*), 0 to 1
  chroma: number // alpha-weighted mean (max - min) channel spread, 0 to 1
  glow: [number, number, number] | null // main colour, brightened; null for grey or black-and-white logos
}

const linear = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
// L* rather than luma, so saturated reds and blues (luma ~0.2) are not mistaken for dark.
const lightness = (r: number, g: number, b: number) => {
  const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
  return y > 0.008856 ? (116 * Math.cbrt(y) - 16) / 100 : (903.3 * y) / 100
}

export function analyze(d: ArrayLike<number>, w: number, h: number): Analysis {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, sa = 0, sx = 0, sy = 0, sl = 0, sc = 0
  // Main colour: saturated pixels vote into 12 hue buckets (an average would turn multicolour logos muddy).
  const hues = Array.from({ length: 12 }, () => [0, 0, 0, 0]) // weight, r, g, b
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = d[i + 3]
      if (a <= 16) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      const wa = a / 255, r = d[i], g = d[i + 1], b = d[i + 2]
      sa += wa
      sx += wa * (x + 0.5)
      sy += wa * (y + 0.5)
      sl += wa * lightness(r, g, b)
      const max = Math.max(r, g, b), spread = max - Math.min(r, g, b)
      sc += (wa * spread) / 255
      if (spread > 64 && max > 48) {
        const h = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4 // 0 to 6
        const bucket = hues[Math.floor(h * 2) % 12], v = (wa * spread) / 255
        bucket[0] += v
        bucket[1] += v * r
        bucket[2] += v * g
        bucket[3] += v * b
      }
    }
  if (x1 < 0) return { box: null, fill: 0, com: { x: 0, y: 0 }, lum: 0, chroma: 0, glow: null }
  const box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
  const top = hues.reduce((a, b) => (b[0] > a[0] ? b : a))
  // Brighten to full strength so even a navy logo glows; under 5% saturated ink counts as no colour.
  const peak = Math.max(top[1], top[2], top[3])
  const glow = top[0] > 0.05 * sa ? ([1, 2, 3].map((i) => Math.round((255 * top[i]) / peak)) as [number, number, number]) : null
  return { box, fill: sa / (box.w * box.h), com: { x: sx / sa, y: sy / sa }, lum: sl / sa, chroma: sc / sa, glow }
}

export type Layout = {
  mode: "plain" | "white" | "plate"
  scale: number // design px per source px
  centre: { x: number; y: number } // source px placed at the tile centre
}

export function layout(a: Analysis): Layout | null {
  const { box } = a
  if (!box) return null
  const longest = Math.max(box.w, box.h)
  const bboxCentre = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  const dark = a.lum < 0.28
  if (dark && a.chroma >= 0.12) {
    // Dark and colourful: recolouring would lose the brand, so it sits on a light plate, fitted with 5px padding.
    return { mode: "plate", scale: (PLATE - 2 * PLATE_PAD) / longest, centre: bboxCentre }
  }
  // Equal ink area: a full square lands at 26px, a circle near 30px; the longest side stays within 20 to 34px.
  const side = Math.min(MAX_SIDE, Math.max(MIN_SIDE, longest * Math.sqrt(TARGET_AREA / (a.fill * box.w * box.h))))
  return {
    mode: dark ? "white" : "plain",
    scale: side / longest,
    // Optical centre: halfway between the box centre and the centre of mass.
    centre: { x: (bboxCentre.x + a.com.x) / 2, y: (bboxCentre.y + a.com.y) / 2 }
  }
}

/** Ink box on the tile in design px, for the dev overlay. */
export function inkBox(a: Analysis, l: Layout) {
  const b = a.box!
  const s = l.scale
  return [TILE / 2 + (b.x - l.centre.x) * s, TILE / 2 + (b.y - l.centre.y) * s, b.w * s, b.h * s].map((v) => Math.round(v * 10) / 10)
}

// ---------- browser side ----------

async function pixels(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  const w = img.naturalWidth, h = img.naturalHeight
  const ctx = new OffscreenCanvas(w, h).getContext("2d")!
  ctx.drawImage(img, 0, 0)
  return { img, w, h, data: ctx.getImageData(0, 0, w, h).data }
}

// Chrome answers a page it has no icon for with its default favicon (a globe) rather than an error.
export const defaultFaviconUrl = () => faviconUrl("https://missing-favicon.invalid/")
let globe: Promise<Uint8ClampedArray | null> | undefined
const defaultIcon = () => (globe ??= pixels(defaultFaviconUrl()).then((p) => p.data, () => null))

export type Logo = { src: string; plate: boolean; ink: number[]; glow: string | null }

async function render(url: string): Promise<Logo | null> {
  const p = await pixels(faviconUrl(url))
  const ref = await defaultIcon()
  if (ref && ref.length === p.data.length && ref.every((v, i) => v === p.data[i])) return null
  const a = analyze(p.data, p.w, p.h)
  const l = layout(a)
  if (!l) return null
  const ctx = new OffscreenCanvas(OUT, OUT).getContext("2d")!
  const k = l.scale * (OUT / TILE)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(p.img, OUT / 2 - l.centre.x * k, OUT / 2 - l.centre.y * k, p.w * k, p.h * k)
  if (l.mode === "white") {
    ctx.globalCompositeOperation = "source-in"
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)"
    ctx.fillRect(0, 0, OUT, OUT)
  }
  const blob = await ctx.canvas.convertToBlob({ type: "image/png" })
  const src = await new Promise<string>((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.readAsDataURL(blob)
  })
  return { src, plate: l.mode === "plate", ink: inkBox(a, l), glow: a.glow && `rgb(${a.glow.join(" ")})` }
}

// One storage key for all logos; bump the version to re-process every icon after changing the rules above.
const CACHE_KEY = "iconCache"
const CACHE_VERSION = 3
// Keyed by page URL: two shortcuts on one site each keep their own entry.
type Cache = { version: number; entries: Record<string, Logo> }

const readCache = async (): Promise<Cache> => {
  const c = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] as Cache | undefined
  return c?.version === CACHE_VERSION ? c : { version: CACHE_VERSION, entries: {} }
}
let cacheRead: Promise<Cache> | undefined
let writes = Promise.resolve()
// change() edits the entries and says whether to write them back.
const update = (change: (entries: Cache["entries"]) => boolean) =>
  (writes = writes.then(async () => {
    const c = await readCache() // re-read so tiles finishing together (or other tabs) don't drop each other's entries
    if (change(c.entries)) await chrome.storage.local.set({ [CACHE_KEY]: c })
  }).catch((err) => console.error("Icon cache not saved:", err)))

const remember = (url: string, entry: Logo) => update((e) => ((e[url] = entry), true))

/** Drops logos of removed or edited shortcuts: every new tab reads the whole cache. */
export const forgetLogosExcept = (urls: string[]) =>
  update((e) => {
    const stale = Object.keys(e).filter((u) => !urls.includes(u))
    stale.forEach((u) => delete e[u])
    return stale.length > 0
  })

export type LogoState = { state: "loading" } | { state: "processing" } | { state: "letter" } | ({ state: "ready" } & Logo)

/** Balanced logo for a shortcut. "processing" shows the plain favicon; "loading" (a cache read, a few ms) shows nothing. */
export function useLogo(url: string): LogoState {
  const [s, set] = useState<LogoState>({ state: "loading" })
  useEffect(() => {
    let live = true
    ;(async () => {
      const hit = (await (cacheRead ??= readCache())).entries[url]
      if (hit) return live && set({ state: "ready", ...hit })
      live && set({ state: "processing" })
      const logo = await render(url).catch(() => null)
      if (!live) return
      if (!logo) return set({ state: "letter" })
      set({ state: "ready", ...logo })
      remember(url, logo)
    })()
    return () => {
      live = false
    }
  }, [url])
  return s
}
