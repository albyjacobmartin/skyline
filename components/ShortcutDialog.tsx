import { useState } from "react"

import type { Shortcut } from "~lib/store"
import { hostName, normalizeUrl } from "~lib/url"

import { useModal } from "./useModal"

export function ShortcutDialog(props: { shortcut?: Shortcut; onSave: (s: Shortcut) => void; onClose: () => void }) {
  const modal = useModal(props.onClose)
  const [name, setName] = useState(props.shortcut?.name ?? "")
  const [url, setUrl] = useState(props.shortcut?.url ?? "")
  const [invalid, setInvalid] = useState(false)
  const title = props.shortcut ? "Edit shortcut" : "Add shortcut"

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const href = normalizeUrl(url)
    if (!href) return setInvalid(true)
    props.onSave({ id: props.shortcut?.id ?? crypto.randomUUID(), name: name.trim() || hostName(href), url: href })
    props.onClose()
  }

  return (
    <dialog {...modal} className="dialog glass" aria-labelledby="dialog-title">
      <form className="dialog-body" onSubmit={submit} noValidate>
        <h2 id="dialog-title" className="title">{title}</h2>
        <label className="field">
          <span>Name</span>
          <input value={name} placeholder="Notion" autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>URL</span>
          <input
            value={url}
            placeholder="notion.so"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby="url-help"
            onChange={(e) => {
              setUrl(e.target.value)
              setInvalid(false)
            }}
          />
        </label>
        <p id="url-help" className={invalid ? "help error" : "help"} aria-live="polite">
          {invalid ? "Enter a web address, like notion.so" : "The icon is picked up from the site automatically."}
        </p>
        <div className="actions">
          <button type="button" className="ghost" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="primary">Save</button>
        </div>
      </form>
    </dialog>
  )
}
