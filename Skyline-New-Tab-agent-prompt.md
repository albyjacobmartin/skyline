# Build "Skyline New Tab", a Chrome new-tab extension (Plasmo)

You are building a Chrome extension that replaces the new tab page with a calm, designed one. It is a **UI-level design change, not a tool**. The design is already decided; implement it faithfully and do not redesign. Work in this repo (empty or near-empty). Ask me only if something below is contradictory or missing.

## Product

A new tab with: a large centered clock and date, a row of shortcut icons, a customize button that opens a customize panel, and a user-chosen wallpaper behind everything. Open source on GitHub, personal use. **No Chrome Web Store publishing.** All data stays local, no network calls, no analytics.

## Stack and constraints

- Plasmo (pin `plasmo@0.90.5`), React 18, TypeScript (strict), Manifest V3. Root `newtab.tsx` overrides the new tab automatically.
- Plain CSS in one stylesheet with CSS variables for tokens. No Tailwind, no UI library.
- Storage: `@plasmohq/storage` + `useStorage` on `chrome.storage.local` for settings and shortcuts. The wallpaper goes in **IndexedDB** (Blob), because chrome.storage is too small for photos.
- Permissions: `storage`, `favicon`, `unlimitedStorage`. No host permissions.
- Shortcut icons come from Chrome's favicon cache: `chrome.runtime.getURL("/_favicon/") + "?pageUrl=" + encodeURIComponent(url) + "&size=64"`. If the image errors, fall back to a tile showing the site's first letter.
- Fonts bundled locally (works offline): `@fontsource/newsreader` (500, 500-italic) and `@fontsource/instrument-sans` (400, 500). No Google Fonts links.
- Keep dependencies minimal. Do not add a dependency for a few lines of code.

### Known pitfalls (already hit once)

1. `plasmo build` fails with `Undefined dialect json specified` because of a `@lezer/lr` version clash. Fix in package.json: `"overrides": { "@mischnic/json-sourcemap@0.1.1": { "@lezer/lr": "1.3.14" } }`, then reinstall from scratch.
2. Plasmo fails the build if `assets/icon.png` is missing. Create a 512x512 placeholder icon.
3. When writing `useStorage` setters, merge stored values over defaults (`{...DEFAULTS, ...stored}`) so future settings added later do not break existing installs.
4. The wallpaper layer needs overscan (`inset: -24px`) so the blur filter never shows edges.

## Design decisions (final)

**Look:** the chosen design is "Skyline Serif". Calm, editorial, glassy, built around a blue-hour city skyline photo. Fonts "not too thin, not too thick".

**Reference in Figma** (file key `203zdgawgsMG8ZyIttRaWO`, page "V1"), if you have the Figma MCP:
- `6:427` main new tab (chosen design)
- `9:7` customize panel open
- `9:75` add-shortcut dialog
- `9:143` shortcut hover state with menu
- `10:30` the three customize-button options (we chose **1, Quiet circle**)
- `7:2` the wallpaper photo

**The Figma frames still show a navy/amber panel. The colour rules below override them.** Do not edit or delete anything in Figma.

### Tokens

- Text: `#fff` at 100 / 80 / 60%. Hairline borders: white at 18%.
- Fonts: Fraunces (variable, with optical sizing) for the time, panel/dialog titles (weight 300) and tile letters (400). Instrument Sans for the date, tile labels and all controls. Both bundled; no CDN.
- **Accent is white, no hue.** Used only for: a toggle that is on (white track, dark knob `#14171f`), slider fill and thumb, focus ring (2px white, 2px offset), the selected segment (white at 94% with dark text), the primary Save button.
- Danger `#FFA3A3` for "Remove" and the invalid-URL state only.
- **Glass surfaces are transparent, not a fixed colour.** Panel, dialog, menu, tiles and the customize button all use: `backdrop-filter: blur(40px) saturate(140%)` (blur 24px for tiles, 20px for the button), a dark tint `rgba(0,0,0,var(--tint))`, a 1px hairline border, and a soft shadow on floating surfaces.
- **Adaptive tint.** When a wallpaper is set, downscale to 16x16, compute average luminance 0 to 1, store it with the image. `--tint = 0.25 + 0.35 * lum`. Tiles and the button use `tint * 1.1`, hover `tint * 1.6`. Also drive a soft dark radial "veil" behind the clock: `0.12 + 0.3 * lum`. Without a wallpaper assume `lum = 0.15`. This is what keeps white text readable on bright photos.

### Main screen (1920x1080 reference, scale with clamp/vw)

- Wallpaper full-bleed, `cover`. Filters: `blur(blur * 0.2 px) brightness(1 - dim/100)`.
- Content stack centered horizontally, starting about 10vh from the top. This is the band where Google's logo and search bar used to be, and it keeps the skyline landmarks (towers) visible below.
- **Time:** Fraunces weight 100 (Thin, or 400 with "Clock weight: Regular"), `min(clamp(6rem, 23vw, 22rem), 41vh)` times the Clock size setting, letter-spacing -2%, line-height 1, white, `text-shadow: 0 4px 28px rgba(0,0,0,.4)`. Each digit sits in a fixed-width slot (the bundled Fraunces has no tabular figures) so nothing shifts each second; the colon is lifted to the figures' middle. 12-hour by default with no AM/PM shown, 24-hour optional. Seconds optional. Use `Intl.DateTimeFormat(...).formatToParts`.
- **Date:** Instrument Sans 400, 12% of the full time size times the Date size setting (min 15px), letter-spacing +4%, white at 92%, same shadow. Always "Saturday, 19 December" (day before month, English names). The gap from the digits' baseline to the date's capitals is 0.18 of the time size.
- **Shortcuts row:** 44px under the date, centered, wrapping, max-width about 1160px. Each item is 104px wide, 14px gap: a 64px icon tile (radius 22px "Rounded", or 50% "Circle"), then the label in Instrument Sans Medium 15px at 90% white, 10px below. Tile: glass with 1px hairline. The icon is the site favicon at 32px. Labels are optional.
- The last item in the row is always **"+ Add shortcut"** (plus glyph, same tile style).
- **Shortcut hover/focus (C4):** tile lifts 2px and gets the stronger tint; a 26px round "more" (three dots) button appears at the icon's top-right (also visible on keyboard focus). It opens a menu: "Edit shortcut", "Remove" (danger colour). Menu is glass, 204px wide, closes on outside click and Escape, first item focused on open. Only the primary pointer gets hover motion (`@media (hover: hover)`).
- **Customize button ("Quiet circle"):** 48px circle, fixed bottom-right (32px margins), glass, sliders icon (22px, white). Opens the panel. **Do not render anything in the top-right corner** (Chrome's apps grid and avatar cannot live in an extension). No search bar, no Google logo, no Gmail/Images links.
- Default shortcuts on first run: Gmail, YouTube, Figma, Notion, Claude, Spotify (real URLs). Shortcuts open in the same tab.

### Customize panel (C2)

Right-side drawer: 448px wide, radius 28, top about 96px, right 24px, glass. A light scrim (`rgba(0,0,0,.2)`) sits behind it; clicking the scrim or pressing Escape closes it. Close button top-right (36px circle). Title "Customize" in Fraunces 300, 30px. Content, in order:

- **Clock**
  - Time format: segmented "24-hour" / "12-hour" (12-hour default)
  - Clock weight: segmented "Thin" / "Regular" (Thin default)
  - Clock size slider, 30% to 100% of the full size (default 70%)
  - Show seconds: toggle (off by default)
  - Show date: toggle (on)
  - Date size slider, 30% to 100%, separate from the clock (default 70%; shown while the date is on)
- **Shortcuts**
  - Show labels: toggle (off)
  - Tile shape: segmented "Circle" / "Rounded" (Rounded default)
  - Tile size slider, 32px to 64px (default 48px); the logo, letter, corner radius, glow and menu button scale with it
- **Background**
  - 392x132 preview of the current image with a "Change image" pill (opens a file picker, `image/*`)
  - Dim slider (default 20%)
  - Blur slider (default 0%)
- **Footer:** "Reset to defaults" (text button; resets settings but keeps the wallpaper and shortcuts) and a muted note "Saved on this device".

Section headings are small, sentence case, white at 60%, not all caps. Every setting applies live and persists immediately. No save button.

### Add / edit shortcut dialog (C3)

Centered glass modal, 520px wide, stronger scrim (`rgba(0,0,0,.45)`), title "Add shortcut" (or "Edit shortcut") in Fraunces 300, 32px. Fields: **Name** (placeholder "Notion", autofocus) and **URL** (placeholder "notion.so"). Focused field gets a 2px white border. Helper text under the URL: "The icon is picked up from the site automatically." Buttons: Cancel (ghost) and Save (white). Enter submits, Escape cancels.
- Normalize the URL: prepend `https://` if there is no scheme; require a hostname containing a dot. Invalid shows the error "Enter a web address, like notion.so" in the danger colour, with the field border in danger, and nothing is saved.
- Empty name falls back to the hostname without `www.`.
- Edit pre-fills the dialog; the stored id is kept.
- Reorder by dragging a tile (pointer events, no library): under 4px of movement is still a click; after a drag the link does not open. The dragged tile lifts (scale 1.06) and follows the pointer, the others slide aside in 180ms (no slide with reduced motion). Drop saves the order; Escape or a drop outside the row cancels. The add tile stays last. Alt+Left/Right moves the focused tile and keeps focus.

### Wallpaper behaviour

- First run: the bundled photo `assets/default-wallpaper.jpg` (credited in the README). The navy-to-amber gradient only shows behind it if the image fails to load. Chrome's own wallpaper is not available to extensions, so "Change image" is our own control, and "Use default" brings the bundled photo back.
- On image pick: shrink a photo larger than the screen to just cover it (JPEG stays JPEG; other types become WebP to keep transparency), then store the Blob + luminance in IndexedDB and update immediately. Revoke old object URLs. A `customWallpaper` flag in chrome.storage lets the default photo skip the IndexedDB read.
- The bundled default photo is the only one shipped. Any bundled image needs a licence that allows it and a credit in the README.

### States and quality bar

- Empty state: with every shortcut removed, only "+ Add shortcut" shows; it must still look intentional.
- All controls are real `button` / `input` / `a` elements with visible focus rings, `role="switch"` + `aria-checked` on toggles, `radiogroup` for segmented controls, `dialog` roles with labels, `aria-invalid` + described-by on the URL field, and labels on icon-only buttons.
- Respect `prefers-reduced-motion` (disable transitions and animations). Motion is minimal: 150ms ease-out hover/toggle transitions, a 200ms fade/rise on panel and dialog open. No decorative or looping animation. Never use `transition: all`.
- Text contrast on glass must stay at least 4.5:1 on both the default gradient and a very bright photo (test with a white/snowy image).
- Layout must hold from 1280px to 2560px wide, and not break at narrow widths (the shortcut row wraps).

## Plan of work

1. Scaffold the Plasmo project, fix the pitfalls above, get an empty `newtab.tsx` loading in Chrome.
2. Tokens + fonts + wallpaper layer + clock/date.
3. Shortcuts row, favicons, add/edit dialog, hover menu, persistence.
4. Customize panel with every setting wired live; wallpaper upload, IndexedDB, adaptive tint.
5. Polish: focus order, reduced motion, empty state, bright-photo contrast check, resize check.
6. Repo hygiene: README (what it is, `npm run dev` / `npm run build`, how to Load unpacked, permissions and why, privacy note: nothing leaves the device), MIT LICENSE, `.gitignore`, a short "Credits" section with a placeholder for the photographer.

## Definition of done

- `npm run build` succeeds with no errors; `tsc --noEmit` is clean.
- Loaded unpacked, opening a new tab shows the design above; every setting in the panel works and survives closing and reopening the browser.
- Real favicons appear for the default shortcuts (verify in a real Chrome, not a stubbed page).
- Add, edit, remove and reset all work. An invalid URL is rejected with the message above.
- No network requests are made by the page (check the Network tab), and no permissions beyond the three listed.

## Out of scope for v1

Search bar, weather, todo/notes, themes beyond what is listed, sync across devices, Web Store packaging, drag-to-reorder shortcuts, a settings page outside the panel. Do not add them. If you think one is needed, say so and wait.

## How to work

Commit in small steps along the plan above. After each step, say what you verified (not only what you wrote). If a decision here conflicts with what you find in the code or tooling, stop and tell me instead of improvising.
