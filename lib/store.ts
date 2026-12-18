import { Storage } from "@plasmohq/storage"
import { useStorage } from "@plasmohq/storage/hook"

const instance = new Storage({ area: "local" })

export type Settings = {
  hour12: boolean
  seconds: boolean
  showDate: boolean
  labels: boolean
  shape: "circle" | "rounded"
  dim: number
  blur: number
}

export const DEFAULTS: Settings = {
  hour12: false,
  seconds: false,
  showDate: true,
  labels: true,
  shape: "rounded",
  dim: 20,
  blur: 0
}

export type Shortcut = { id: string; name: string; url: string }

const DEFAULT_SHORTCUTS: Shortcut[] = [
  ["Gmail", "https://mail.google.com/"],
  ["YouTube", "https://www.youtube.com/"],
  ["Figma", "https://www.figma.com/"],
  ["Notion", "https://www.notion.so/"],
  ["Claude", "https://claude.ai/"],
  ["Spotify", "https://open.spotify.com/"]
].map(([name, url], i) => ({ id: `default-${i}`, name, url }))

// Stored values merge over defaults so settings added later don't break existing installs.
export const useSettings = () =>
  useStorage<Settings>({ key: "settings", instance }, (v) => ({ ...DEFAULTS, ...v }))

export const useShortcuts = () =>
  useStorage<Shortcut[]>({ key: "shortcuts", instance }, (v) => v ?? DEFAULT_SHORTCUTS)
