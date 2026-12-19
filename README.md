# Skyline New Tab

A calm, designed new tab page for Chrome. It shows a large clock and date, a row of your shortcuts, and a wallpaper: a city skyline at dusk until you choose your own. There is no search bar, no feed and no account.

Everything stays on your device. The page makes no network requests and collects no analytics.

## Features

- A clock in 12-hour (no AM/PM) or 24-hour format, with optional seconds, and the date written day first ("Saturday, 19 December")
- Shortcuts with real site icons from Chrome's favicon cache, resized so logos of different shapes look the same size. Hovering a tile lifts it with a soft light in the logo's own colour. You can add, edit and remove shortcuts, and reorder them by dragging (or Alt+Left/Right on a focused tile).
- A customize panel (the round button, bottom right) with Clock, Shortcuts and Background tabs, a photo preview, and every change applied immediately:
  - Clock: time format, weight, size, show seconds, show date, date size
  - Shortcuts: show labels, tile shape (circle or rounded), tile size
  - Background: your own image (or back to the default), dim, blur
- Glass surfaces adjust to how bright your wallpaper is, so the text stays readable on light photos

## Install (load unpacked)

This extension is not on the Chrome Web Store. Build it and load it yourself:

```sh
npm install
npm run build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `build/chrome-mv3-prod` folder.
4. Open a new tab. If Chrome asks whether to keep the change to your new tab page, choose **Keep it**.

## Develop

```sh
npm run dev        # watch build into build/chrome-mv3-dev, load that folder unpacked
npm run build      # production build into build/chrome-mv3-prod
npm run typecheck  # tsc --noEmit
npm test           # URL, logo-balance, reorder and photo-size tests (Node's built-in runner)
npm run e2e        # browser checks on the production build (needs Chromium: see e2e/run.mjs)
```

In a dev build, open the new tab with `?grid=1` (for example `chrome-extension://<id>/newtab.html?grid=1`) to see an alignment overlay: icon keylines and ink boxes, optical centres, the clock's centre line and nested corner radii. Production builds leave it out.

Built with [Plasmo](https://www.plasmo.com/), React 18 and TypeScript. Styles are one plain CSS file (`style.css`).

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Saves your settings, shortcuts and their prepared logos in `chrome.storage.local` |
| `favicon` | Shows shortcut icons from Chrome's own favicon cache, so no request goes to the sites |
| `unlimitedStorage` | Lets a large wallpaper photo be stored in IndexedDB |

The extension has no host permissions and cannot read the pages you visit.

## Privacy

Nothing leaves your device. Settings, shortcuts and the prepared shortcut logos live in Chrome's local extension storage; a logo is deleted when you remove its shortcut. Your wallpaper lives in the extension's IndexedDB; a photo larger than your screen is stored shrunk to the screen's size, so new tabs open faster. Pick it again if you move to a sharper screen. Nothing syncs across devices. Fonts are bundled with the extension, so the page loads no web fonts.

A shortcut shows a generic globe icon until you have visited the site at least once in Chrome. The icon comes from Chrome's cache, not from the site.

## Credits

- Default wallpaper (`assets/default-wallpaper.jpg`): [Breathtaking skyline of Kuala Lumpur at dusk](https://www.pexels.com/photo/breathtaking-skyline-of-kuala-lumpur-at-dusk-35059637/) by [Mohammed Alim](https://www.pexels.com/@apyfz/) on Pexels, used under the [Pexels License](https://www.pexels.com/license/)
- Fonts: [Fraunces](https://fonts.google.com/specimen/Fraunces) and [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) (SIL Open Font License), via Fontsource

## License

[MIT](LICENSE)
