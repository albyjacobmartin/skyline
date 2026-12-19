import "@fontsource-variable/fraunces/opsz.css" // weight and optical-size axes
import "@fontsource/instrument-sans/400.css"
import "@fontsource/instrument-sans/500.css"
import "./style.css"

import defaultWallpaperUrl from "url:~assets/default-wallpaper.jpg"

import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"

import { CustomizePanel } from "~components/CustomizePanel"
import { ShortcutDialog } from "~components/ShortcutDialog"
import { defaultFaviconUrl, faviconUrl, useLogo } from "~lib/icon"
import { useSettings, useShortcuts, type Settings, type Shortcut } from "~lib/store"
import { clearWallpaper, loadWallpaper, luminance, saveWallpaper } from "~lib/wallpaper"

// Tab icon: Chrome's default favicon. (Asking for chrome://newtab/'s icon returns this extension's own icon.)
document.head.append(Object.assign(document.createElement("link"), { rel: "icon", href: defaultFaviconUrl() }))

// Chrome fetches a font only once visible text uses it, and the page starts hidden, so request them now.
const fontsReady = Promise.all(
  ["100 1em 'Fraunces Variable'", "400 1em 'Instrument Sans'", "500 1em 'Instrument Sans'"].map((f) => document.fonts.load(f))
).catch(() => {})

// The page shows this same decoded element: a CSS background or a new <img> with the same URL decodes again, after the page appears.
async function decoded(src: string) {
  const img = new Image()
  img.src = src
  await img.decode().catch(() => {}) // an image that won't decode still lets the page show
  return img
}

// Shown until the user picks their own wallpaper. Its luminance, measured once with luminance() on the file.
// shortcut: re-measure DEFAULT_LUM if the default image changes.
const DEFAULT_LUM = 0.23

// ?grid=1 alignment overlay. The NODE_ENV check is replaced at build time, so production bundles drop it entirely.
const GridOverlay =
  process.env.NODE_ENV !== "production" && new URLSearchParams(location.search).has("grid")
    ? lazy(() => import("~components/GridOverlay"))
    : null

export default function NewTab() {
  const [settings, setSettings, { isLoading: settingsLoading }] = useSettings()
  const [shortcuts, setShortcuts, { isLoading: shortcutsLoading }] = useShortcuts()
  const [wallpaper, setWallpaper] = useState<{ img: HTMLImageElement; lum: number }>()
  const wallRef = useRef<HTMLDivElement>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [editing, setEditing] = useState<Shortcut | "new" | null>(null)
  const [fontsLoaded, setFontsLoaded] = useState(false)

  useEffect(() => {
    fontsReady.then(() => setFontsLoaded(true))
    // A store that can't be read shows the default photo too.
    loadWallpaper()
      .catch(() => undefined)
      .then(async (w) => (w ? show(URL.createObjectURL(w.blob), w.lum) : show(defaultWallpaperUrl, DEFAULT_LUM)))
  }, [])

  // Before paint, so the photo is in place on the same frame the clock appears.
  useLayoutEffect(() => {
    if (wallpaper) wallRef.current?.replaceChildren(wallpaper.img)
  }, [wallpaper])

  // Clock, shortcuts and wallpaper appear together, once fonts, settings and the decoded photo are all ready.
  const ready = fontsLoaded && !settingsLoading && !shortcutsLoading && wallpaper !== undefined

  async function show(src: string, lum: number) {
    const img = await decoded(src)
    setWallpaper((old) => {
      if (old) URL.revokeObjectURL(old.img.src) // no-op for the bundled file's URL
      return { img, lum }
    })
  }

  async function changeWallpaper(file: File) {
    const lum = await luminance(file)
    await saveWallpaper({ blob: file, lum })
    await show(URL.createObjectURL(file), lum)
  }

  async function resetWallpaper() {
    await clearWallpaper()
    await show(defaultWallpaperUrl, DEFAULT_LUM)
  }

  const lum = wallpaper?.lum ?? DEFAULT_LUM
  const vars = { "--tint": 0.25 + 0.35 * lum, "--veil": 0.12 + 0.5 * lum, "--clock-scale": settings.clockSize / 100, "--date-scale": settings.dateSize / 100 } as CSSProperties

  return (
    <div className="app" style={vars}>
      <div
        ref={wallRef}
        className="wallpaper"
        data-ready={ready}
        style={{ filter: `blur(${settings.blur * 0.2}px) brightness(${1 - settings.dim / 100})` }}
      />
      <div className="veil" />
      <main className="stack" hidden={!ready}>
        <Clock settings={settings} />
        <Shortcuts
          shortcuts={shortcuts ?? []} // a live update after the key is deleted arrives as undefined
          settings={settings}
          onAdd={() => setEditing("new")}
          onEdit={setEditing}
          onRemove={(id) => setShortcuts((list = []) => list.filter((s) => s.id !== id))}
        />
      </main>
      <button className="customize glass" aria-label="Customize" onClick={() => setPanelOpen(true)}>
        <SlidersIcon />
      </button>
      {panelOpen && (
        <CustomizePanel
          settings={settings}
          onChange={(patch) => setSettings((s) => ({ ...s!, ...patch }))}
          wallpaperUrl={wallpaper?.img.src}
          // Only a picked photo lives at a blob: URL; the bundled one is a file in the extension.
          onDefaultWallpaper={wallpaper?.img.src.startsWith("blob:") ? resetWallpaper : undefined}
          onWallpaper={changeWallpaper}
          onClose={() => setPanelOpen(false)}
        />
      )}
      {editing && (
        <ShortcutDialog
          shortcut={editing === "new" ? undefined : editing}
          onSave={(s) =>
            setShortcuts((list = []) =>
              editing === "new" ? [...list, s] : list.map((x) => (x.id === s.id ? s : x))
            )
          }
          onClose={() => setEditing(null)}
        />
      )}
      {GridOverlay && (
        <Suspense fallback={null}>
          <GridOverlay />
        </Suspense>
      )}
    </div>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    // Tick on each whole second; a plain 1s interval drifts across second boundaries and skips or repeats seconds.
    let id = 0
    const tick = () => {
      setNow(new Date())
      id = window.setTimeout(tick, 1000 - (Date.now() % 1000))
    }
    tick()
    return () => clearTimeout(id)
  }, [])
  return now
}

// Always day before month ("Saturday, 19 December"), with English names.
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" })

function Clock({ settings }: { settings: Settings }) {
  const now = useNow()
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: settings.seconds ? "2-digit" : undefined,
    hourCycle: settings.hour12 ? "h12" : "h23"
  })
    .formatToParts(now)
    .filter((p) => p.type !== "dayPeriod") // 12-hour shows no AM/PM
  const date = DATE.formatToParts(now).reduce((o, p) => ({ ...o, [p.type]: p.value }), {} as Record<string, string>)

  return (
    <>
      <time className="time" data-weight={settings.clockWeight} dateTime={now.toISOString()}>
        {parts.map((p, i) =>
          p.type === "literal" ? (
            p.value.trim() && <span key={i} className="colon">{p.value}</span>
          ) : (
            // Each digit in a fixed-width slot: Fraunces' bundled build has no tabular figures, so the clock would shift each second.
            [...p.value].map((c, j) => <span key={`${i}-${j}`} className="digit">{c}</span>)
          )
        )}
      </time>
      {settings.showDate && <p className="date">{`${date.weekday}, ${date.day} ${date.month}`}</p>}
    </>
  )
}

function Shortcuts(props: {
  shortcuts: Shortcut[]
  settings: Settings
  onAdd: () => void
  onEdit: (s: Shortcut) => void
  onRemove: (id: string) => void
}) {
  const { settings } = props
  return (
    <ul
      className="shortcuts"
      data-shape={settings.shape}
      data-labels={settings.labels}
      style={{ "--tile": `${settings.tileSize}px` } as CSSProperties}>
      {props.shortcuts.map((s) => (
        <ShortcutItem key={s.id} shortcut={s} onEdit={() => props.onEdit(s)} onRemove={() => props.onRemove(s.id)} />
      ))}
      <li className="item">
        <button className="tile-link" onClick={props.onAdd} onPointerMove={track}>
          <span className="tile">
            <PlusIcon />
          </span>
          <span className="label">Add shortcut</span>
        </button>
      </li>
    </ul>
  )
}

// Shimmer: the light spot on the hovered tile follows the pointer.
function track(e: React.PointerEvent<HTMLElement>) {
  const tile = e.currentTarget.querySelector<HTMLElement>(".tile")!
  const r = tile.getBoundingClientRect()
  tile.style.setProperty("--mx", `${e.clientX - r.left}px`)
  tile.style.setProperty("--my", `${e.clientY - r.top}px`)
}

function ShortcutItem({ shortcut, onEdit, onRemove }: { shortcut: Shortcut; onEdit: () => void; onRemove: () => void }) {
  const logo = useLogo(shortcut.url)
  const [menuOpen, setMenuOpen] = useState(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    menuRef.current?.querySelector("button")?.focus()
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !moreRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setMenuOpen(false)
      moreRef.current?.focus()
    }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  const pick = (action: () => void) => () => {
    setMenuOpen(false)
    action()
  }

  return (
    <li className="item" data-menu={menuOpen}>
      <a className="tile-link" href={shortcut.url} onPointerMove={track}>
        <span className="tile" style={logo.state === "ready" && logo.glow ? ({ "--glow": logo.glow } as CSSProperties) : undefined}>
          {logo.state === "letter" ? (
            <span className="letter" aria-hidden="true">{shortcut.name.charAt(0).toUpperCase()}</span>
          ) : logo.state === "ready" ? (
            <>
              {logo.plate && <span className="plate" />}
              <img className="logo" src={logo.src} alt="" data-ink={logo.ink.join(" ")} />
            </>
          ) : logo.state === "processing" ? (
            <img src={faviconUrl(shortcut.url)} width={16} height={16} alt="" />
          ) : null}
        </span>
        <span className="label">{shortcut.name}</span>
      </a>
      <button
        ref={moreRef}
        className="more"
        aria-label={`More options for ${shortcut.name}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}>
        <DotsIcon />
      </button>
      {menuOpen && (
        <div ref={menuRef} className="menu glass" role="menu" aria-label={shortcut.name}>
          <button role="menuitem" onClick={pick(onEdit)}>Edit shortcut</button>
          <button role="menuitem" className="danger" onClick={pick(onRemove)}>Remove</button>
        </div>
      )}
    </li>
  )
}

const SlidersIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
    <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
    <circle cx="15" cy="8" r="2" />
    <circle cx="9" cy="16" r="2" />
  </svg>
)

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)

const DotsIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)
