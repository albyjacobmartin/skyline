import type { CSSProperties } from "react"

import { faviconUrl, useLogo } from "~lib/icon"
import type { Shortcut } from "~lib/store"

/** A shortcut's icon tile: its balanced logo, the plain favicon while that is prepared, or the name's first letter. */
export function Tile({ shortcut }: { shortcut: Shortcut }) {
  const logo = useLogo(shortcut.url)
  return (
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
  )
}

export const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)
