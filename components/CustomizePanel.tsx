import { useId, useRef, type ReactNode } from "react"

import { DEFAULTS, type Settings } from "~lib/store"

import { useModal } from "./useModal"

export function CustomizePanel(props: {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  wallpaperUrl?: string
  onWallpaper: (file: File) => Promise<void>
  onDefaultWallpaper?: () => Promise<void> // set only while the user's own photo is showing
  onClose: () => void
}) {
  const { settings: s, onChange } = props
  const modal = useModal(props.onClose)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <dialog {...modal} className="panel glass" aria-labelledby="panel-title">
      <div className="panel-body">
        <header className="panel-head">
          <h2 id="panel-title" className="title">Customize</h2>
          <button className="close" aria-label="Close" onClick={props.onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <section aria-labelledby="sec-clock">
          <h3 id="sec-clock">Clock</h3>
          <Segmented
            label="Time format"
            value={s.hour12}
            options={[[false, "24-hour"], [true, "12-hour"]]}
            onChange={(hour12) => onChange({ hour12 })}
          />
          <Segmented
            label="Clock weight"
            value={s.clockWeight}
            options={[["thin", "Thin"], ["regular", "Regular"]]}
            onChange={(clockWeight) => onChange({ clockWeight })}
          />
          <Slider label="Clock size" min={30} value={s.clockSize} onChange={(clockSize) => onChange({ clockSize })} />
          <Toggle label="Show seconds" checked={s.seconds} onChange={(seconds) => onChange({ seconds })} />
          <Toggle label="Show date" checked={s.showDate} onChange={(showDate) => onChange({ showDate })} />
          {s.showDate && <Slider label="Date size" min={30} value={s.dateSize} onChange={(dateSize) => onChange({ dateSize })} />}
        </section>

        <section aria-labelledby="sec-shortcuts">
          <h3 id="sec-shortcuts">Shortcuts</h3>
          <Toggle label="Show labels" checked={s.labels} onChange={(labels) => onChange({ labels })} />
          <Segmented
            label="Tile shape"
            value={s.shape}
            options={[["circle", "Circle"], ["rounded", "Rounded"]]}
            onChange={(shape) => onChange({ shape })}
          />
          <Slider label="Tile size" min={32} max={64} unit="px" value={s.tileSize} onChange={(tileSize) => onChange({ tileSize })} />
        </section>

        <section aria-labelledby="sec-bg">
          <h3 id="sec-bg">Background</h3>
          <div className="preview" style={{ backgroundImage: props.wallpaperUrl ? `url(${props.wallpaperUrl})` : undefined }}>
            {props.onDefaultWallpaper && (
              <button
                className="pill pill-left"
                onClick={() => props.onDefaultWallpaper!().catch((err) => console.error("Wallpaper not reset:", err))}>
                Use default
              </button>
            )}
            <button className="pill" onClick={() => fileRef.current?.click()}>Change image</button>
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
          <Slider label="Dim" value={s.dim} onChange={(dim) => onChange({ dim })} />
          <Slider label="Blur" value={s.blur} onChange={(blur) => onChange({ blur })} />
        </section>

        <footer className="panel-foot">
          <button className="text-btn" onClick={() => onChange(DEFAULTS)}>Reset to defaults</button>
          <span className="note">Saved on this device</span>
        </footer>
      </div>
    </dialog>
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
      <div className="segmented" role="radiogroup" aria-labelledby={id} onKeyDown={onKeyDown}>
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

function Slider(props: { label: string; value: number; min?: number; max?: number; unit?: string; onChange: (v: number) => void }) {
  const { label, value, min = 0, max = 100, unit = "%", onChange } = props
  const id = useId()
  return (
    <div className="slider">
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
        style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
