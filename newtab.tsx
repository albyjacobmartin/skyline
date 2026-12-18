import "@fontsource/newsreader/500.css"
import "@fontsource/newsreader/500-italic.css"
import "@fontsource/instrument-sans/400.css"
import "@fontsource/instrument-sans/500.css"
import "./style.css"

import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react"

import { CustomizePanel } from "~components/CustomizePanel"
import { ShortcutDialog } from "~components/ShortcutDialog"
import { defaultFaviconUrl, faviconUrl, useLogo } from "~lib/icon"
import { useSettings, useShortcuts, type Settings, type Shortcut } from "~lib/store"
import { loadWallpaper, luminance, saveWallpaper } from "~lib/wallpaper"

// Tab icon: Chrome's default favicon. (Asking for chrome://newtab/'s icon returns this extension's own icon.)
document.head.append(Object.assign(document.createElement("link"), { rel: "icon", href: defaultFaviconUrl() }))

// ?grid=1 alignment overlay. The NODE_ENV check is replaced at build time, so production bundles drop it entirely.
const GridOverlay =
  process.env.NODE_ENV !== "production" && new URLSearchParams(location.search).has("grid")
    ? lazy(() => import("~components/GridOverlay"))
    : null

export default function NewTab() {
  const [settings, setSettings, { isLoading: settingsLoading }] = useSettings()
  const [shortcuts, setShortcuts, { isLoading: shortcutsLoading }] = useShortcuts()
  const [wallpaper, setWallpaper] = useState<{ url: string; lum: number } | null>()
  const [panelOpen, setPanelOpen] = useState(false)
  const [editing, setEditing] = useState<Shortcut | "new" | null>(null)

  useEffect(() => {
    loadWallpaper()
      .then((w) => setWallpaper(w ? { url: URL.createObjectURL(w.blob), lum: w.lum } : null))
      .catch(() => setWallpaper(null))
  }, [])

  async function changeWallpaper(file: File) {
    const lum = await luminance(file)
    await saveWallpaper({ blob: file, lum })
    setWallpaper((old) => {
      if (old) URL.revokeObjectURL(old.url)
      return { url: URL.createObjectURL(file), lum }
    })
  }

  const lum = wallpaper?.lum ?? 0.15
  const vars = { "--tint": 0.25 + 0.35 * lum, "--veil": 0.12 + 0.5 * lum } as CSSProperties

  return (
    <div className="app" style={vars}>
      <div
        className="wallpaper"
        data-ready={wallpaper !== undefined}
        style={{
          backgroundImage: wallpaper ? `url(${wallpaper.url})` : undefined,
          filter: `blur(${settings.blur * 0.2}px) brightness(${1 - settings.dim / 100})`
        }}
      />
      <div className="veil" />
      <main className="stack" hidden={settingsLoading || shortcutsLoading}>
        <Clock settings={settings} />
        <Shortcuts
          shortcuts={shortcuts}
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
          wallpaperUrl={wallpaper?.url}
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
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

// Newsreader 500 tabular figures, .time style: ink gap (em) left and right of each digit's cell, measured from pixels.
// The outer digits decide where the ink sits, so the clock shifts by half their difference to centre the ink.
// shortcut: tied to the bundled font and the -0.03em tracking; re-measure if either changes.
const DIGIT_LEFT = [0.0366, 0.0823, 0.0503, 0.064, 0.0122, 0.0564, 0.064, 0.0671, 0.0549, 0.0503]
const DIGIT_RIGHT = [0.0372, 0.0661, 0.0539, 0.0737, 0.0158, 0.0676, 0.0509, 0.0448, 0.057, 0.0646]

function inkShift(digits: string) {
  const first = Number(digits[0]), last = Number(digits[digits.length - 1])
  return Number.isInteger(first) && Number.isInteger(last) ? (DIGIT_RIGHT[last] - DIGIT_LEFT[first]) / 2 : 0
}

function Clock({ settings }: { settings: Settings }) {
  const now = useNow()
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: settings.seconds ? "2-digit" : undefined,
    hourCycle: settings.hour12 ? "h12" : "h23"
  }).formatToParts(now)
  const date = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now)

  return (
    <>
      <time
        className="time"
        dateTime={now.toISOString()}
        style={{ translate: `${inkShift(parts.filter((p) => p.type !== "literal" && p.type !== "dayPeriod").map((p) => p.value).join(""))}em 0` }}>
        {parts.map((p, i) =>
          p.type === "dayPeriod" ? (
            <span key={i} className="period">{p.value}</span>
          ) : p.type === "literal" ? (
            p.value.trim() && <span key={i} className="colon">{p.value}</span>
          ) : (
            p.value
          )
        )}
      </time>
      {settings.showDate && <p className="date">{date}</p>}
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
    <ul className="shortcuts" data-shape={settings.shape} data-labels={settings.labels}>
      {props.shortcuts.map((s) => (
        <ShortcutItem key={s.id} shortcut={s} onEdit={() => props.onEdit(s)} onRemove={() => props.onRemove(s.id)} />
      ))}
      <li className="item">
        <button className="tile-link" onClick={props.onAdd}>
          <span className="tile">
            <PlusIcon />
          </span>
          <span className="label">Add shortcut</span>
        </button>
      </li>
    </ul>
  )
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
      <a className="tile-link" href={shortcut.url}>
        <span className="tile">
          {logo.state === "letter" ? (
            <span className="letter" aria-hidden="true">{shortcut.name.charAt(0).toUpperCase()}</span>
          ) : logo.state === "ready" ? (
            <>
              {logo.plate && <span className="plate" />}
              <img className="logo" src={logo.src} alt="" data-ink={logo.ink.join(" ")} />
            </>
          ) : logo.state === "processing" ? (
            <img src={faviconUrl(shortcut.url)} width={32} height={32} alt="" />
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
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)

const DotsIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)
