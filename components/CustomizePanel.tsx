import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

import { DEFAULTS, type Settings, type Shortcut } from "~lib/store"

import { PlusIcon, Tile } from "./Tile"
import { useModal } from "./useModal"

const TABS = ["Clock", "Shortcuts", "Background"] as const
type Tab = (typeof TABS)[number]
let lastTab: Tab = "Clock" // the panel reopens on the last-used tab while the page is open

const CLOSE_MS = 140 // the close animation in style.css
const PREVIEW_W = 336 // background preview width, to scale the blur to it
const PREVIEW_TILE_MAX = 54 // five tiles with 12px gaps fill the 320px inside the preview group

export function CustomizePanel(props: {
  settings: Settings
  shortcuts: Shortcut[]
  onChange: (patch: Partial<Settings>) => void
  wallpaperUrl?: string
  onWallpaper: (file: File) => Promise<void>
  onDefaultWallpaper?: () => Promise<void> // set only while the user's own photo is showing
  onClose: () => void
}) {
  const { settings: s, onChange } = props
  const id = useId()

  // Close plays a short fade before the dialog unmounts.
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => {
      modal.ref.current?.close() // first, so onClose can move focus out of what was a modal
      props.onClose()
    }, CLOSE_MS)
    return () => clearTimeout(t)
  }, [closing])
  const modal = useModal(() => setClosing(true))

  const [tab, setTab] = useState<Tab>(lastTab)
  const [animate, setAnimate] = useState(false) // content slides in only for pointer changes
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const select = (t: Tab, byPointer: boolean) => {
    lastTab = t
    setAnimate(byPointer)
    setTab(t)
  }
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab)
    const next = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    select(TABS[next], false)
    tabRefs.current[next]?.focus()
  }

  // A short viewport scrolls the content (no scrollbar); a fade at the bottom shows there is more.
  const scrollRef = useRef<HTMLDivElement>(null)
  const [fade, setFade] = useState(false)
  useLayoutEffect(() => {
    const el = scrollRef.current!
    const update = () => setFade(el.scrollTop + el.clientHeight < el.scrollHeight - 1)
    el.scrollTop = 0
    update()
    el.onscroll = update
    const ro = new ResizeObserver(update)
    ro.observe(el)
    ro.observe(el.firstElementChild!)
    return () => ro.disconnect()
  }, [tab])

  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <dialog {...modal} className="panel" data-closing={closing || undefined} aria-labelledby={`${id}-title`}>
      <header className="panel-head">
        <h2 id={`${id}-title`} className="title">Customize</h2>
        <button className="close" aria-label="Close" onClick={() => setClosing(true)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      <div className="tabs" role="tablist" aria-label="Settings" style={{ "--i": TABS.indexOf(tab) } as CSSProperties} onKeyDown={onTabKey}>
        {TABS.map((t, i) => (
          <button
            key={t}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            id={`${id}-tab-${i}`}
            className="tab"
            role="tab"
            aria-selected={t === tab}
            aria-controls={t === tab ? `${id}-tabpanel` : undefined}
            tabIndex={t === tab ? 0 : -1}
            onClick={() => t !== tab && select(t, true)}>
            {t}
          </button>
        ))}
      </div>

      <div ref={scrollRef} className="panel-scroll" data-fade={fade}>
        <div
          key={tab}
          id={`${id}-tabpanel`}
          className="tab-content"
          role="tabpanel"
          aria-labelledby={`${id}-tab-${TABS.indexOf(tab)}`}
          data-animate={animate || undefined}>
          {tab === "Clock" && (
            <>
              <div className="group rows">
                <Segmented label="Time format" value={s.hour12} options={[[false, "24-hour"], [true, "12-hour"]]} onChange={(hour12) => onChange({ hour12 })} />
                <Segmented label="Clock weight" value={s.clockWeight} options={[["thin", "Thin"], ["regular", "Regular"]]} onChange={(clockWeight) => onChange({ clockWeight })} />
                <Slider label="Clock size" min={30} value={s.clockSize} onChange={(clockSize) => onChange({ clockSize })} />
                <Toggle label="Show seconds" checked={s.seconds} onChange={(seconds) => onChange({ seconds })} />
              </div>
              <div className="group rows">
                <Toggle label="Show date" checked={s.showDate} onChange={(showDate) => onChange({ showDate })} />
                <Slider label="Date size" min={30} value={s.dateSize} disabled={!s.showDate} onChange={(dateSize) => onChange({ dateSize })} />
              </div>
            </>
          )}

          {tab === "Shortcuts" && (
            <>
              <div className="group tile-preview-group" aria-hidden="true">
                <span className="caption">Preview</span>
                <ul
                  className="tile-preview"
                  data-shape={s.shape}
                  data-labels={s.labels}
                  style={{ "--tile": `${Math.min(s.tileSize, PREVIEW_TILE_MAX)}px` } as CSSProperties}>
                  {props.shortcuts.slice(0, 4).map((sc) => (
                    <li key={sc.id}>
                      <Tile shortcut={sc} />
                      <span className="label">{sc.name}</span>
                    </li>
                  ))}
                  <li>
                    <span className="tile">
                      <PlusIcon />
                    </span>
                    <span className="label">Add shortcut</span>
                  </li>
                </ul>
              </div>
              <div className="group rows">
                <Toggle label="Show labels" checked={s.labels} onChange={(labels) => onChange({ labels })} />
                <Segmented label="Tile shape" value={s.shape} options={[["circle", "Circle"], ["rounded", "Rounded"]]} onChange={(shape) => onChange({ shape })} />
                <Slider label="Tile size" min={32} max={64} unit="px" value={s.tileSize} onChange={(tileSize) => onChange({ tileSize })} />
              </div>
            </>
          )}

          {tab === "Background" && (
            <>
              <div className="group media">
                <div className="bg-preview" aria-hidden="true">
                  <div
                    className="bg-photo"
                    style={{
                      backgroundImage: props.wallpaperUrl ? `url(${props.wallpaperUrl})` : undefined,
                      filter: `blur(${(s.blur * 0.2 * PREVIEW_W) / innerWidth}px) brightness(${1 - s.dim / 100})`
                    }}
                  />
                  <span className="mini-clock">10:42</span>
                </div>
                <div className="bg-actions">
                  <button className="btn-light" onClick={() => fileRef.current?.click()}>Change image</button>
                  <button
                    className="btn-quiet"
                    disabled={!props.onDefaultWallpaper}
                    onClick={() => props.onDefaultWallpaper?.().catch((err) => console.error("Wallpaper not reset:", err))}>
                    Use default
                  </button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ""
                    // A file that won't decode keeps the current wallpaper.
                    if (file) props.onWallpaper(file).catch((err) => console.error("Wallpaper not changed:", err))
                  }}
                />
              </div>
              <div className="group rows">
                <Slider label="Dim" value={s.dim} onChange={(dim) => onChange({ dim })} />
                <Slider label="Blur" value={s.blur} onChange={(blur) => onChange({ blur })} />
              </div>
            </>
          )}
        </div>
      </div>

      <Footer saved={JSON.stringify(s) + props.wallpaperUrl} onReset={() => onChange(DEFAULTS)} />
    </dialog>
  )
}

/** "Reset to defaults" with an in-place confirmation, and "Saved on this device", whose check brightens after each save. */
function Footer({ saved, onReset }: { saved: string; onReset: () => void }) {
  const [asking, setAsking] = useState(false)
  const resetRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)

  function finish(reset: boolean) {
    refocus.current = !!confirmRef.current?.contains(document.activeElement)
    setAsking(false)
    if (reset) onReset()
  }
  useEffect(() => {
    if (!asking) {
      if (refocus.current) resetRef.current?.focus()
      refocus.current = false
      return
    }
    cancelRef.current?.focus()
    const t = setTimeout(() => finish(false), 4000) // cancels itself
    return () => clearTimeout(t)
  }, [asking])

  // The settings arrive here only after the storage write, so a change means it is saved.
  const [flash, setFlash] = useState(0)
  const last = useRef(saved)
  useEffect(() => {
    if (saved === last.current) return
    last.current = saved
    setFlash((n) => n + 1)
  }, [saved])

  return (
    <footer className="panel-foot">
      {asking ? (
        <div ref={confirmRef} className="confirm" role="group" aria-label="Reset all settings?">
          <span>Reset all settings?</span>
          <button className="danger" onClick={() => finish(true)}>Reset</button>
          <button ref={cancelRef} onClick={() => finish(false)}>Cancel</button>
        </div>
      ) : (
        <>
          <button ref={resetRef} className="reset" onClick={() => setAsking(true)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            Reset to defaults
          </button>
          <span className="note">
            <svg key={flash} className={flash ? "flash" : undefined} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Saved on this device
          </span>
        </>
      )}
    </footer>
  )
}

function Row({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="row">
      <label htmlFor={id} id={`${id}-label`}>{label}</label>
      {children}
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <Row label={label} id={id}>
      <button id={id} className="switch" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} />
    </Row>
  )
}

function Segmented<T extends string | boolean>(props: {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = props.options.findIndex(([v]) => v === props.value)

  // Radiogroup keyboard pattern: arrows move the selection, Tab leaves the group.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (index + step + props.options.length) % props.options.length
    props.onChange(props.options[next][0])
    refs.current[next]?.focus()
  }

  return (
    <div className="row">
      <span id={id}>{props.label}</span>
      <div
        className="segmented"
        role="radiogroup"
        aria-labelledby={id}
        style={{ "--i": index, "--n": props.options.length } as CSSProperties}
        onKeyDown={onKeyDown}>
        {props.options.map(([v, text], i) => (
          <button
            key={text}
            ref={(el) => {
              refs.current[i] = el
            }}
            role="radio"
            aria-checked={v === props.value}
            tabIndex={v === props.value ? 0 : -1}
            onClick={() => props.onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function Slider(props: {
  label: string
  value: number
  min?: number
  max?: number
  unit?: string
  disabled?: boolean
  onChange: (v: number) => void
}) {
  const { label, value, min = 0, max = 100, unit = "%", disabled, onChange } = props
  const id = useId()
  return (
    <div className="slider" data-disabled={disabled || undefined}>
      <div className="slider-head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>
          {value}
          {unit}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        style={{ "--p": (value - min) / (max - min) } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
