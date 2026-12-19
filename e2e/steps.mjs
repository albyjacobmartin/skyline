import fs from "node:fs"
import http from "node:http"
import path from "node:path"

export default async function (h) {
  const { open, ev, shot, size, click, clickSel, hover, send, check, sleep, center, storage, requests, errors, outDir } = h
  const key = async (k, keyCode, text, alt = false) => {
    const modifiers = alt ? 1 : 0
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: keyCode, text, modifiers })
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: keyCode, modifiers })
    await sleep(250)
  }
  const Esc = () => key("Escape", 27)
  const Enter = () => key("Enter", 13, "\r")
  const Tab = () => key("Tab", 9)
  const Right = () => key("ArrowRight", 39)
  const type = async (t) => { await send("Input.insertText", { text: t }); await sleep(100) }
  const active = () => ev(`const a = document.activeElement; return (a.getAttribute('aria-label') || a.textContent || a.tagName).trim()`)
  const names = () => ev(`return [...document.querySelectorAll('.shortcuts .label')].map(e => e.textContent)`)
  const dialogOpen = (sel) => ev(`return !!document.querySelector(${JSON.stringify(sel)})?.open`)

  // Contrast: sample the rendered background next to a text element, composite white at alpha over it.
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  const contrast = async (label, sel, alpha, dx = 0, dy = 0) => {
    const { data } = await send("Page.captureScreenshot", { format: "png" })
    const px = await ev(`
      const el = document.querySelector(${JSON.stringify(sel)}); const r = el.getBoundingClientRect();
      const img = new Image(); img.src = 'data:image/png;base64,${data}'; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d'); c.drawImage(img, 0, 0);
      // darkest-to-brightest background around the text box (outside it), take the brightest = worst case
      const pts = [[r.left - 6 + ${dx}, r.top + r.height/2 + ${dy}], [r.right + 6 + ${dx}, r.top + r.height/2 + ${dy}], [r.left + r.width/2, r.top - 4], [r.left + r.width/2, r.bottom + 4]];
      return pts.map(([x, y]) => [...c.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3));`)
    const bg = px.reduce((a, b) => (L(b) > L(a) ? b : a))
    const fg = bg.map((c) => 255 * alpha + c * (1 - alpha))
    const ratio = (L(fg) + 0.05) / (L(bg) + 0.05)
    check(`contrast ${label}: ${ratio.toFixed(2)}:1`, ratio >= 4.5, `bg rgb(${bg.join(",")})`)
    return ratio
  }

  // ---------- first run ----------
  await open()
  let st = await storage()
  check("first run persists merged default settings", JSON.stringify(Object.keys(JSON.parse(st.settings)).sort()) === JSON.stringify(["blur", "clockSize", "clockWeight", "dateSize", "dim", "hour12", "labels", "seconds", "shape", "showDate", "tileSize"]))
  check("first run has 6 default shortcuts", JSON.parse(st.shortcuts).length === 6, (await names()).join(", "))
  check("nothing rendered in top-right corner", await ev(`return document.elementsFromPoint(innerWidth - 40, 40).every(e => e.matches('html,body,#__plasmo,.app,.wallpaper,.wallpaper img,.veil,.stack'))`))
  check("first run shows the bundled wallpaper", await ev(`const i = document.querySelector('.wallpaper img'); return i.src.startsWith('chrome-extension://') && i.complete && i.naturalWidth === 1920`))

  // Pitfall 3: an old install with fewer keys gets new defaults merged in
  await ev(`await chrome.storage.local.set({ settings: JSON.stringify({ hour12: false }) })`)
  await open()
  st = JSON.parse((await storage()).settings)
  check("stored settings merge over defaults", st.hour12 === false && st.dim === 20 && st.labels === false && st.shape === "rounded")
  await ev(`await chrome.storage.local.set({ settings: JSON.stringify({}) })`)
  await open()

  // ---------- hover + menu ----------
  const [tx, ty] = await center(".item:nth-child(3) .tile")
  await hover(tx, ty)
  await sleep(500) // the lift takes 400ms
  check("hover shows the more button", (await ev(`return getComputedStyle(document.querySelector('.item:nth-child(3) .more')).opacity`)) === "1")
  check("hover lifts the tile 2px", (await ev(`return getComputedStyle(document.querySelector('.item:nth-child(3) .tile')).transform`)).includes("-2"))
  await shot("02-hover")
  await clickSel(".item:nth-child(3) .more")
  check("menu opens with first item focused", (await active()) === "Edit shortcut")
  await shot("03-menu")
  await Esc()
  check("Escape closes menu and refocuses the more button", !(await ev(`return !!document.querySelector('.menu')`)) && (await active()).startsWith("More options for Google Drive"))
  await clickSel(".item:nth-child(3) .more")
  await click(200, 900)
  check("outside click closes menu", !(await ev(`return !!document.querySelector('.menu')`)))

  // keyboard: focus link then tab to more button shows it
  await ev(`document.querySelector('.item:nth-child(2) .tile-link').focus()`)
  await Tab()
  check("keyboard focus reveals the more button", (await active()).startsWith("More options for Gmail") && (await ev(`return getComputedStyle(document.activeElement).opacity`)) === "1")

  // ---------- edit ----------
  const figmaId = JSON.parse((await storage()).shortcuts)[2].id
  await clickSel(".item:nth-child(3) .more")
  await Enter() // activates focused "Edit shortcut"
  check("edit dialog opens prefilled", (await ev(`return [document.querySelector('#dialog-title').textContent, ...[...document.querySelectorAll('.dialog input')].map(i => i.value)].join('|')`)) === "Edit shortcut|Google Drive|https://drive.google.com/drive/my-drive")
  check("Name field has focus", (await ev(`return document.activeElement.placeholder`)) === "Notion")
  await ev(`document.activeElement.select()`)
  await type("Drive")
  await Enter()
  let list = JSON.parse((await storage()).shortcuts)
  check("edit keeps the id and saves the name", list[2].id === figmaId && list[2].name === "Drive" && !(await dialogOpen(".dialog")))
  check("focus returns to the page after the dialog", (await active()) !== "BODY")

  // ---------- add: invalid, then valid ----------
  await clickSel(".item:last-child .tile-link")
  check("add dialog opens with title", (await ev(`return document.querySelector('#dialog-title').textContent`)) === "Add shortcut")
  await type("Bad")
  await Tab()
  await type("notion")
  await Enter()
  const err = await ev(`const i = document.querySelectorAll('.dialog input')[1]; return [i.getAttribute('aria-invalid'), document.getElementById(i.getAttribute('aria-describedby')).textContent, getComputedStyle(i).borderColor]`)
  check("invalid URL shows the error", err[0] === "true" && err[1] === "Enter a web address, like notion.so" && err[2] === "rgb(255, 163, 163)", err.join(" | "))
  check("invalid URL saves nothing", JSON.parse((await storage()).shortcuts).length === 6 && (await dialogOpen(".dialog")))
  await shot("04-dialog-invalid")
  await type(".so")
  await Enter()
  list = JSON.parse((await storage()).shortcuts)
  check("valid URL is normalized and saved", list.at(-1).url === "https://notion.so/" && list.at(-1).name === "Bad")

  await clickSel(".item:last-child .tile-link")
  await Tab()
  await type("www.wikipedia.org")
  await Enter()
  list = JSON.parse((await storage()).shortcuts)
  check("empty name falls back to hostname without www", list.at(-1).name === "wikipedia.org")

  await clickSel(".item:last-child .tile-link")
  await type("Nope")
  await Esc()
  check("Escape cancels the dialog", !(await dialogOpen(".dialog")) && JSON.parse((await storage()).shortcuts).length === 8)

  // ---------- remove ----------
  for (const n of [8, 7]) {
    await clickSel(`.item:nth-child(${n}) .more`)
    await clickSel(".menu .danger")
  }
  check("remove deletes shortcuts", (await names()).join() === "YouTube,Gmail,Drive,Calendar,GitHub,LinkedIn,Add shortcut")

  // ---------- panel ----------
  await size(1440, 810)
  await clickSel(".customize")
  check("customize opens the panel", await dialogOpen(".panel"))
  check("panel first focus is inside it", await ev(`return document.querySelector('.panel').contains(document.activeElement)`))
  const label = (t) => `[...document.querySelectorAll('.panel label, .panel button')].find(e => e.textContent.trim() === ${JSON.stringify(t)})`
  const clickText = async (t) => click(...(await ev(`const r = ${label(t)}.getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]`)))
  const fits = () => ev(`const s = document.querySelector('.panel-scroll'); return s.scrollHeight <= s.clientHeight`)
  check("tabs use tablist, tab and tabpanel roles", await ev(`return document.querySelectorAll('.panel [role=tablist] [role=tab]').length === 3 && !!document.querySelector('.panel [role=tabpanel]') && document.querySelector('[role=tab][aria-selected=true]').textContent === 'Clock'`))
  check("Clock tab fits at 1440x810 (no scrolling)", await fits())
  await shot("05-panel-clock")
  // Keyboard: arrows, Home and End move between tabs; focus follows.
  await ev(`document.querySelector('[role=tab][aria-selected=true]').focus()`)
  await Right()
  check("ArrowRight selects the next tab", (await active()) === "Shortcuts" && (await ev(`return !!document.querySelector('.tile-preview')`)))
  await key("End", 35)
  check("End selects the last tab", (await active()) === "Background")
  await key("Home", 36)
  check("Home selects the first tab", (await active()) === "Clock")
  await key("ArrowLeft", 37)
  check("ArrowLeft wraps to the last tab", (await active()) === "Background")
  check("Background tab fits at 1440x810", await fits())
  await key("Home", 36)

  await clickText("12-hour")
  check("12-hour shows no AM/PM", await ev(`const t = document.querySelector('.time').textContent; return !/[AP]M/i.test(t) && /^\\d{1,2}:\\d{2}$/.test(t.trim())`), await ev(`return document.querySelector('.time').textContent`))
  check("clock is thin by default", (await ev(`return getComputedStyle(document.querySelector('.time')).fontWeight`)) === "100")
  await clickText("Regular")
  check("clock weight Regular applies", (await ev(`return getComputedStyle(document.querySelector('.time')).fontWeight`)) === "400")
  check("saving brightens the check", await ev(`return !!document.querySelector('.note svg.flash')`))
  await clickText("Thin")
  check("date reads like 'Saturday, 19 December'", /^[A-Z][a-z]+day, \d{1,2} [A-Z][a-z]+$/.test(await ev(`return document.querySelector('.date').textContent`)))
  await clickText("Show seconds")
  check("seconds toggle (via its label) shows seconds", (await ev(`return document.querySelector('.time').textContent.replace(/[^0-9]/g, '').length`)) >= 5)
  check("switch exposes role and aria-checked", await ev(`return document.querySelectorAll('.panel [role=switch][aria-checked=true]').length === 2`))
  const range = (name) => `[...document.querySelectorAll('.panel .slider')].find(s => s.textContent.includes('${name}')).querySelector('input')`
  const timeBefore = await ev(`return parseFloat(getComputedStyle(document.querySelector('.time')).fontSize)`)
  const dateBefore = await ev(`return parseFloat(getComputedStyle(document.querySelector('.date')).fontSize)`)
  await ev(`${range("Date size")}.focus()`)
  for (let i = 0; i < 20; i++) await key("ArrowRight", 39)
  const dateAfter = await ev(`return parseFloat(getComputedStyle(document.querySelector('.date')).fontSize)`)
  const timeNow = await ev(`return parseFloat(getComputedStyle(document.querySelector('.time')).fontSize)`)
  check("date size slider grows only the date", JSON.parse((await storage()).settings).dateSize === 90 && Math.abs(dateAfter / dateBefore - 90 / 70) < 0.01 && timeNow === timeBefore, `${dateBefore} -> ${dateAfter}`)
  await clickText("Show date")
  check("show date off hides the date", !(await ev(`return !!document.querySelector('.date')`)))
  check("Date size dims and turns off with the date", await ev(`const i = ${range("Date size")}; return i.disabled && i.getAttribute('aria-disabled') === 'true' && getComputedStyle(i.closest('.slider')).opacity === '0.4'`))
  check("arrow keys move a radiogroup selection", await (async () => {
    await ev(`document.querySelector('[role=radiogroup] [aria-checked=true]').focus()`)
    await key("ArrowLeft", 37)
    return JSON.parse((await storage()).settings).hour12 === false
  })())
  const before = await ev(`return parseFloat(getComputedStyle(document.querySelector('.time')).fontSize)`)
  await ev(`${range("Clock size")}.focus()`)
  for (let i = 0; i < 10; i++) await key("ArrowLeft", 37)
  const after = await ev(`return parseFloat(getComputedStyle(document.querySelector('.time')).fontSize)`)
  check("clock size slider shrinks the clock", JSON.parse((await storage()).settings).clockSize === 60 && Math.abs(after / before - 60 / 70) < 0.01, `${before} -> ${after}`)

  await clickText("Shortcuts")
  check("Shortcuts tab fits at 1440x810", await fits())
  check("preview shows four shortcuts and the add tile", (await ev(`return document.querySelectorAll('.tile-preview .tile').length`)) === 5)
  await shot("05-panel-shortcuts")
  check("labels off (default) hides labels visually, keeps link names", await ev(`const l = document.querySelector('.shortcuts .label'); return l.getBoundingClientRect().width <= 1 && document.querySelector('.tile-link').textContent.includes('YouTube')`))
  await clickText("Show labels")
  check("labels toggle shows labels, in the preview too", await ev(`return document.querySelector('.shortcuts .label').getBoundingClientRect().width > 1 && document.querySelector('.tile-preview .label').getBoundingClientRect().width > 1`))
  await clickText("Circle")
  const halfTile = await ev(`return document.querySelector('.tile').getBoundingClientRect().width / 2 + 'px'`)
  check("circle shape, in the preview too", (await ev(`return getComputedStyle(document.querySelector('.tile')).borderRadius`)) === halfTile && (await ev(`const t = document.querySelector('.tile-preview .tile'); return getComputedStyle(t).borderRadius === t.getBoundingClientRect().width / 2 + 'px'`)))
  await ev(`${range("Tile size")}.focus()`)
  for (let i = 0; i < 8; i++) await key("ArrowRight", 39)
  const tile = await ev(`const t = document.querySelector('.tile'); return [t.getBoundingClientRect().width, getComputedStyle(t).borderRadius]`)
  check("tile size slider resizes tiles and their corners", JSON.parse((await storage()).settings).tileSize === 56 && tile[0] === 56 && tile[1] === "28px", tile.join(" "))
  check("preview tiles follow the size, capped to fit five", (await ev(`return document.querySelector('.tile-preview .tile').getBoundingClientRect().width`)) === 54)

  await clickText("Background")
  await shot("05-panel-background")
  await ev(`${range("Dim")}.focus()`)
  for (let i = 0; i < 5; i++) await Right()
  const s1 = JSON.parse((await storage()).settings)
  check("dim slider applies live and persists", s1.dim === 25 && (await ev(`return document.querySelector('.wallpaper').style.filter`)).includes("brightness(0.75)"))
  check("preview applies Dim", (await ev(`return document.querySelector('.bg-photo').style.filter`)).includes("brightness(0.75)"))
  await ev(`${range("Blur")}.focus()`)
  for (let i = 0; i < 10; i++) await Right()
  check("blur slider applies live", (await ev(`return document.querySelector('.wallpaper').style.filter`)).includes("blur(2px)"))
  await shot("06-panel-changed")
  await Esc()
  check("Escape closes the panel", !(await dialogOpen(".panel")))
  check("Escape returns focus to the Customize button", (await active()) === "Customize")
  await clickSel(".customize")
  check("panel reopens on the last-used tab", (await ev(`return document.querySelector('[role=tab][aria-selected=true]').textContent`)) === "Background")
  // Keyboard only: close, the selected tab, this tab's controls, then the footer.
  const order = []
  await ev(`document.querySelector('.panel .close').focus()`)
  for (let i = 0; i < 6; i++) { order.push(await active()); await key("Tab", 9) } // Use default is disabled on the default photo; INPUT is Dim, then Blur
  check("tab order: close, tabs, controls, footer", order.slice(0, 6).join() === "Close,Background,Change image,INPUT,INPUT,Reset to defaults", order.join(" | "))
  await click(300, 600)
  check("scrim click closes the panel", !(await dialogOpen(".panel")))

  // Short windows: the content scrolls, with no scrollbar and a fade at the bottom.
  await size(1280, 600)
  await clickSel(".customize")
  await clickText("Clock")
  const short = await ev(`const s = document.querySelector('.panel-scroll'); return { bar: s.offsetWidth - s.clientWidth, h: document.querySelector('.panel').getBoundingClientRect().height }`)
  check("1280x600: panel fits the window, no scrollbar", short.bar === 0 && short.h <= 568, JSON.stringify(short))
  await size(1280, 480)
  await sleep(300)
  const tiny = await ev(`const s = document.querySelector('.panel-scroll'); return { scrolls: s.scrollHeight > s.clientHeight, bar: s.offsetWidth - s.clientWidth, fade: s.dataset.fade }`)
  check("1280x480: content scrolls without a scrollbar, with a fade", tiny.scrolls && tiny.bar === 0 && tiny.fade === "true", JSON.stringify(tiny))
  await shot("05-panel-short")
  await Esc()
  await size(1920, 1080)

  // ---------- persistence across reload ----------
  await open()
  const s2 = JSON.parse((await storage()).settings)
  check("settings survive reload", s2.seconds && !s2.showDate && s2.labels && s2.shape === "circle" && s2.dim === 25 && s2.blur === 10)
  check("settings render after reload", await ev(`return !document.querySelector('.date') && getComputedStyle(document.querySelector('.tile')).borderRadius === '28px'`)) // circle at the 56px tile set above

  // ---------- reset ----------
  await clickSel(".customize")
  await clickText("Reset to defaults")
  check("reset asks first, in place", (await ev(`return document.querySelector('.confirm span')?.textContent`)) === "Reset all settings?" && JSON.parse((await storage()).settings).labels === true && (await active()) === "Cancel")
  await sleep(4300)
  check("the question cancels itself after 4 seconds", !(await ev(`return !!document.querySelector('.confirm')`)) && JSON.parse((await storage()).settings).labels === true && (await active()) === "Reset to defaults")
  await clickText("Reset to defaults")
  await clickText("Reset")
  const s3 = JSON.parse((await storage()).settings)
  check("reset restores default settings", JSON.stringify(s3) === JSON.stringify({ hour12: true, clockWeight: "thin", clockSize: 70, dateSize: 70, seconds: false, showDate: true, labels: false, shape: "rounded", tileSize: 48, dim: 20, blur: 0 }))
  check("reset keeps shortcuts", JSON.parse((await storage()).shortcuts)[2].name === "Drive")

  // ---------- contrast on the default photo (panel open) ----------
  await contrast("panel tab 58% (default photo)", ".tab[aria-selected=false]", 0.58)
  await contrast("panel value 65% (default photo)", ".slider output", 0.65)
  await contrast("panel note 50% (default photo)", ".note", 0.5)
  await Esc()

  // ---------- wallpaper ----------
  // Test files: a near-white "photo" (worst case for contrast) and a file that isn't an image.
  const snow = await ev(`const c = new OffscreenCanvas(1600, 900), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 900);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e6ebf0'); x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
    return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())]`)
  fs.writeFileSync(path.join(outDir, "snow.jpg"), Buffer.from(snow))
  fs.writeFileSync(path.join(outDir, "notimage.png"), "not an image")
  const tintBefore = await ev(`return document.querySelector('.app').style.getPropertyValue('--tint')`)
  await clickSel(".customize")
  await clickText("Background")
  const { root } = await send("DOM.getDocument")
  const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: ".panel input[type=file]" })
  await send("DOM.setFileInputFiles", { nodeId, files: [path.join(outDir, "snow.jpg")] })
  await sleep(800)
  const tintAfter = Number(await ev(`return document.querySelector('.app').style.getPropertyValue('--tint')`))
  check("bright photo raises the tint", tintAfter > 0.55, `tint ${tintBefore} -> ${tintAfter.toFixed(3)}`)
  check("wallpaper shows the photo and preview updates", await ev(`return !!document.querySelector('.wallpaper img')?.src.startsWith('blob:') && document.querySelector('.bg-photo').style.backgroundImage.startsWith('url("blob:')`))
  await shot("07-snow-panel")
  await shot("07-snow-panel-background")
  await contrast("panel tab 58% (white photo, default dim)", ".tab[aria-selected=false]", 0.58)
  await contrast("panel label 94% (white photo)", ".slider label", 0.94)
  await contrast("panel value 65% (white photo)", ".slider output", 0.65)
  await contrast("panel note 50% (white photo)", ".note", 0.5)
  await clickText("Clock")
  await shot("07-snow-panel-clock")
  await clickText("Shortcuts")
  await shot("07-snow-panel-shortcuts")
  await clickText("Background") // a new file input: tabs mount their own controls
  const { nodeId: input1 } = await send("DOM.querySelector", { nodeId: (await send("DOM.getDocument")).root.nodeId, selector: ".panel input[type=file]" })
  await send("DOM.setFileInputFiles", { nodeId: input1, files: [path.join(outDir, "notimage.png")] })
  await sleep(800)
  check("undecodable file keeps the wallpaper", Number(await ev(`return document.querySelector('.app').style.getPropertyValue('--tint')`)) === tintAfter)
  await Esc()
  await shot("08-snow-main")
  // Labels are off by default. Write the whole object, as the app does: a live update isn't merged over defaults.
  await ev(`const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: JSON.stringify({ ...JSON.parse(settings), labels: true }) })`)
  await sleep(300)
  await contrast("tile label 90% on white photo (no glass)", ".item:nth-child(1) .label", 0.9)
  await contrast("date 92% on white photo (veil only)", ".date", 0.92)

  // dim 0 worst case
  await ev(`await chrome.storage.local.set({ settings: JSON.stringify({ dim: 0 }) })`)
  await open()
  await clickSel(".customize")
  await contrast("panel tab 58% (white photo, dim 0)", ".tab[aria-selected=false]", 0.58)
  await contrast("panel value 65% (white photo, dim 0)", ".slider output", 0.65)
  await contrast("panel note 50% (white photo, dim 0)", ".note", 0.5)
  await Esc()
  await ev(`await chrome.storage.local.set({ settings: JSON.stringify({}) })`)

  await open()
  check("wallpaper survives reload", await ev(`return !!document.querySelector('.wallpaper img')?.src.startsWith('blob:')`))

  // A camera-sized photo is stored shrunk to just cover the screen, so each new tab decodes fewer pixels.
  const big = await ev(`const c = new OffscreenCanvas(6000, 4000), x = c.getContext('2d'); x.fillStyle = '#345'; x.fillRect(0, 0, 6000, 4000);
    return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())]`)
  fs.writeFileSync(path.join(outDir, "big.jpg"), Buffer.from(big))
  await clickSel(".customize")
  await clickText("Background")
  const { root: root2 } = await send("DOM.getDocument")
  const { nodeId: input2 } = await send("DOM.querySelector", { nodeId: root2.nodeId, selector: ".panel input[type=file]" })
  await send("DOM.setFileInputFiles", { nodeId: input2, files: [path.join(outDir, "big.jpg")] })
  await sleep(1500)
  await Esc()
  await open()
  const fit = await ev(`const i = document.querySelector('.wallpaper img'), W = screen.width * devicePixelRatio, H = screen.height * devicePixelRatio;
    return { w: i.naturalWidth, h: i.naturalHeight, W, H, flag: (await chrome.storage.local.get('customWallpaper')).customWallpaper }`)
  check("big photo stored shrunk to cover the screen", fit.w < 6000 && Math.abs(fit.w / fit.h - 1.5) < 0.01 && fit.w >= fit.W - 1 && fit.h >= fit.H - 1, `${fit.w}x${fit.h} for a ${fit.W}x${fit.H} screen`)
  check("custom photo sets the wallpaper flag", fit.flag === true)

  // ---------- back to the default photo ----------
  await clickSel(".customize")
  await clickText("Background")
  await clickText("Use default")
  check("Use default brings back the bundled photo", await ev(`return document.querySelector('.wallpaper img').src.startsWith('chrome-extension://') && document.querySelector('.btn-quiet').disabled`))
  await Esc()
  await open()
  check("default photo stays after reload", await ev(`return document.querySelector('.wallpaper img').src.startsWith('chrome-extension://')`))
  check("Use default clears the wallpaper flag", (await storage()).customWallpaper === false)

  // ---------- empty state ----------
  await ev(`await chrome.storage.local.set({ shortcuts: JSON.stringify([]) })`)
  await open()
  check("empty state shows only Add shortcut", (await names()).join() === "Add shortcut")
  await shot("09-empty")
  await ev(`await chrome.storage.local.remove('shortcuts')`)

  // ---------- reduced motion ----------
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  await open()
  check("reduced motion disables transitions", (await ev(`return getComputedStyle(document.querySelector('.tile')).transitionDuration`)) === "0s")
  await send("Emulation.setEmulatedMedia", { features: [] })
  check("no transition: all anywhere", !(await ev(`return [...document.styleSheets].flatMap(s => [...s.cssRules]).some(r => /transition:\\s*all/.test(r.cssText))`)))

  // ---------- sizes ----------
  for (const [w, hgt] of [[1280, 800], [2560, 1440], [700, 900], [420, 860], [1440, 810], [1280, 500]]) {
    await size(w, hgt)
    await sleep(400)
    const m = await ev(`const t = document.querySelector('.time').getBoundingClientRect(); return { overflow: document.documentElement.scrollWidth > innerWidth, timeInside: t.left >= 0 && t.right <= innerWidth && t.bottom <= innerHeight, rows: new Set([...document.querySelectorAll('.item')].map(i => Math.round(i.getBoundingClientRect().top))).size }`)
    check(`layout holds at ${w}x${hgt}`, !m.overflow && m.timeInside, `${m.rows} row(s)`)
    await shot(`10-size-${w}`)
  }
  await size(1920, 1080)

  // ---------- reorder ----------
  const ids = async () => JSON.parse((await storage()).shortcuts).map((s) => s.name)
  const setShortcuts = async (n) => {
    const list = Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `S${i}`, url: `https://s${i}.example/` }))
    await ev(`await chrome.storage.local.set({ shortcuts: JSON.stringify(${JSON.stringify(list)}) })`)
    await open()
    // Record clicks that reach the page, and stop them navigating away.
    await ev(`window.__clicks = []; document.addEventListener('click', (e) => { if (e.target.closest('.tile-link')) { window.__clicks.push(e.defaultPrevented); e.preventDefault() } })`)
  }
  const centre = (n) => center(`.shortcuts > li:nth-child(${n}) .tile`)
  const dragTo = async ([x0, y0], [x1, y1], { release = true } = {}) => {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0, y: y0 })
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", clickCount: 1 })
    for (let i = 1; i <= 12; i++) {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * i) / 12, button: "left", buttons: 1 })
      await sleep(25)
    }
    if (release) await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x1, y: y1, button: "left", clickCount: 1 })
    await sleep(400)
  }

  await setShortcuts(8)
  const [cx, cy] = await centre(2)
  await dragTo([cx, cy], [cx + 2, cy + 1]) // under the 4px threshold: a click
  check("a press with tiny movement still clicks through", JSON.stringify(await ev(`return window.__clicks`)) === "[false]")
  await dragTo(await centre(3), await centre(1))
  check("drag moves a tile and saves the order", (await ids()).join() === "S2,S0,S1,S3,S4,S5,S6,S7", (await ids()).join())
  check("a drag does not open the link", JSON.stringify(await ev(`return window.__clicks`)) === "[false,true]")
  check("the page does not scroll while dragging", (await ev(`return scrollY`)) === 0)
  await open()
  check("new order survives a reload", (await names()).slice(0, 3).join() === "S2,S0,S1")
  await dragTo(await centre(1), await centre(9)) // dropped on the add tile: lands just before it
  check("the add tile stays last", (await names()).at(-1) === "Add shortcut" && (await ids()).at(-1) === "S2", (await ids()).join())
  await dragTo(await centre(1), await centre(4), { release: false })
  check("tiles lift while dragging, with the menu button hidden", (await ev(`return getComputedStyle(document.querySelector('.item[data-dragging=true] .tile')).transform`)).startsWith("matrix(1.06") && (await ev(`return getComputedStyle(document.querySelector('.item[data-dragging=true] .more')).opacity`)) === "0")
  await Esc()
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 0, y: 0, button: "left", clickCount: 1 })
  await sleep(300)
  check("Escape cancels a drag", (await ids()).join() === "S0,S1,S3,S4,S5,S6,S7,S2" && (await names()).slice(0, 2).join() === "S0,S1")
  const [ox, oy] = await centre(1)
  await dragTo([ox, oy], [ox + 300, oy + 400])
  check("dropping outside the row cancels", (await ids())[0] === "S0" && (await names())[0] === "S0")
  await ev(`document.querySelector('.shortcuts > li:nth-child(1) .tile-link').focus()`)
  await key("ArrowRight", 39, undefined, true)
  check("Alt+Right moves the focused tile and keeps focus", (await ids()).slice(0, 2).join() === "S1,S0" && (await ev(`return document.activeElement.closest('li').dataset.id`)) === "r0")
  await key("ArrowLeft", 37, undefined, true)
  check("Alt+Left moves it back", (await ids()).slice(0, 2).join() === "S0,S1")

  const [mx, my] = await centre(2)
  await hover(mx, my)
  await sleep(500)
  const orderBefore = (await ids()).join()
  await dragTo(await center(".shortcuts > li:nth-child(2) .more"), await centre(5))
  check("dragging from the menu button does not reorder", (await ids()).join() === orderBefore && !(await ev(`return !!document.querySelector('.menu')`)))

  await setShortcuts(3)
  await ev(`const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: JSON.stringify({ ...JSON.parse(settings), shape: 'circle', labels: true }) })`)
  await open()
  await dragTo(await centre(3), await centre(1))
  check("reorder works with 3 shortcuts, circle tiles and labels on", (await ids()).join() === "S2,S0,S1")
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  await dragTo(await centre(1), await centre(3), { release: false })
  check("reduced motion: tiles move without the slide", (await ev(`return [...document.querySelectorAll('.shortcuts > li[data-id]')].every(l => getComputedStyle(l).transitionDuration === '0s')`)))
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: (await centre(3))[0], y: (await centre(3))[1], button: "left", clickCount: 1 })
  await send("Emulation.setEmulatedMedia", { features: [] })
  await sleep(300)
  await ev(`const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: JSON.stringify({ ...JSON.parse(settings), shape: 'rounded', labels: false }) })`)

  await setShortcuts(12)
  const rows = await ev(`return new Set([...document.querySelectorAll('.shortcuts > li')].map(l => Math.round(l.getBoundingClientRect().top))).size`)
  await dragTo(await centre(1), await centre(11))
  check(`reorder across wrapped rows (${rows} rows, 12 shortcuts)`, rows > 1 && (await ids()).join() === "S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S0,S11", (await ids()).join())
  await ev(`await chrome.storage.local.remove('shortcuts')`)
  await open()

  // ---------- network ----------
  const external = requests.filter((u) => !/^(chrome-extension|chrome|data|blob|about):/.test(u))
  check("page makes no network requests", external.length === 0, external.slice(0, 5).join(" "))
  // The undecodable test file logs "Wallpaper not changed" on purpose; anything else is a real error.
  const unexpected = errors.filter((e) => !e.startsWith("Wallpaper not changed"))
  check("no console errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "))

  // ---------- logo cache: two shortcuts on one site ----------
  // A local site whose pages have an icon; visiting them puts the icon in Chrome's favicon store.
  const ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#f26a1b"/></svg>`
  const server = http.createServer((req, res) => {
    if (req.url === "/icon.svg") return res.writeHead(200, { "content-type": "image/svg+xml" }).end(ICON)
    if (req.url === "/favicon.ico") return res.writeHead(404).end()
    res.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><title>site</title><link rel="icon" href="/icon.svg">`)
  })
  await new Promise((r) => server.listen(8765, "127.0.0.1", r))
  const pages = ["http://site.localhost:8765/a", "http://site.localhost:8765/b"]
  for (const url of pages) { await send("Page.navigate", { url }); await sleep(1500) }
  server.close()
  await open()
  await ev(`await chrome.storage.local.remove('iconCache'); await chrome.storage.local.set({ shortcuts: JSON.stringify(${JSON.stringify(pages.map((url, i) => ({ id: `site-${i}`, name: `Site ${i}`, url })))}) })`)
  await open()
  await sleep(1500)
  const cache = (await storage()).iconCache
  check("each page on one site gets its own cached logo", pages.every((u) => cache?.entries?.[u]?.src), Object.keys(cache?.entries ?? {}).join(" "))
  await open()
  check("cached logos show on the next open", (await ev(`return document.querySelectorAll('.tile img.logo').length`)) === 2)
  check("hover glow uses the logo's colour", (await ev(`return document.querySelector('.tile').style.getPropertyValue('--glow')`)) === "rgb(255 112 28)")
  await ev(`await chrome.storage.local.set({ shortcuts: JSON.stringify(${JSON.stringify([{ id: "site-0", name: "Site 0", url: pages[0] }])}) })`)
  await open()
  await sleep(500)
  const left = Object.keys((await storage()).iconCache.entries)
  check("removing a shortcut drops its cached logo", left.join() === pages[0], left.join(" "))
  await ev(`await chrome.storage.local.remove('shortcuts')`)
}
