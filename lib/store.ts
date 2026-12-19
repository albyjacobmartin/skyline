import { Storage } from "@plasmohq/storage"
import { useStorage } from "@plasmohq/storage/hook"

const instance = new Storage({ area: "local" })

export type Settings = {
  hour12: boolean
  clockWeight: "thin" | "regular"
  clockSize: number // percent of the largest size, 30 to 100
  dateSize: number // same scale as clockSize, set separately
  seconds: boolean
  showDate: boolean
  labels: boolean
  shape: "circle" | "rounded"
  tileSize: number // px, 32 to 64
  dim: number
  blur: number
}

export const DEFAULTS: Settings = {
  hour12: true,
  clockWeight: "thin",
  clockSize: 70,
  dateSize: 70,
  seconds: false,
  showDate: true,
  labels: false,
  shape: "rounded",
  tileSize: 48,
  dim: 20,
  blur: 0
}

export type Shortcut = { id: string; name: string; url: string }

const DEFAULT_SHORTCUTS: Shortcut[] = [
  ["YouTube", "https://www.youtube.com/"],
  ["Gmail", "https://mail.google.com/mail/u/0/#inbox"],
  ["Google Drive", "https://drive.google.com/drive/my-drive"],
  ["Calendar", "https://calendar.google.com/calendar/u/0/r"],
  ["GitHub", "https://github.com/albyjacobmartin"],
  ["LinkedIn", "https://www.linkedin.com/in/albyjacobmartin/"]
].map(([name, url], i) => ({ id: `default-${i}`, name, url }))

// Stored values merge over defaults so settings added later don't break existing installs.
export const useSettings = () =>
  useStorage<Settings>({ key: "settings", instance }, (v) => ({ ...DEFAULTS, ...v }))

export const useShortcuts = () =>
  useStorage<Shortcut[]>({ key: "shortcuts", instance }, (v) => v ?? DEFAULT_SHORTCUTS)
