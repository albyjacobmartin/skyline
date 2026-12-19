// Browser checks: launches Chromium with the built extension, drives it over the DevTools protocol, runs steps.mjs.
// Usage: npm run build && npm run e2e. Needs a Chromium that allows --load-extension (branded Chrome doesn't):
// set CHROME to its path, or install Playwright's once with `npx playwright install chromium`.
// Screenshots and the throwaway profile go to e2e/out/.
import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const buildDir = path.resolve(here, "../build/chrome-mv3-prod")
const outDir = path.join(here, "out")
fs.mkdirSync(outDir, { recursive: true })

// shortcut: finds Playwright's Chromium on Windows only; elsewhere set CHROME.
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME
  const root = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local"), "ms-playwright")
  const dir = fs.existsSync(root) && fs.readdirSync(root).filter((d) => d.startsWith("chromium-")).sort().at(-1)
  const exe = dir && path.join(root, dir, "chrome-win64/chrome.exe")
  if (!exe || !fs.existsSync(exe)) throw new Error("No Chromium found: set CHROME, or run `npx playwright install chromium`.")
  return exe
}
if (!fs.existsSync(path.join(buildDir, "manifest.json"))) throw new Error("No build found: run `npm run build` first.")
const exe = findChrome()
const profile = path.join(outDir, "profile")
const PORT = 9333
fs.rmSync(profile, { recursive: true, force: true })

const proc = spawn(exe, [
  `--user-data-dir=${profile}`,
  `--load-extension=${buildDir}`,
  `--disable-extensions-except=${buildDir}`,
  `--remote-debugging-port=${PORT}`,
  "--no-first-run", "--no-default-browser-check", "--window-size=1920,1080",
  process.env.HEADFUL ? "" : "--headless=new",
  "about:blank"
].filter(Boolean), { stdio: "ignore" })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); break } catch { await sleep(200) }
}
const page = targets.find((t) => t.type === "page")
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener("open", r))
let id = 0
const pending = new Map()
const listeners = []
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result) }
  else listeners.forEach((l) => l(m))
})
const send = (method, params = {}) => new Promise((res, rej) => { pending.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })) })

const results = []
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`) }
const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const shot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" })
  fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, "base64"))
}
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false })
const center = (sel) => ev(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]`)
const click = async (x, y) => {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await sleep(200)
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 })
  await sleep(250)
}
const clickSel = async (sel) => click(...(await center(sel)))
const hover = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
const key = async (k, code = k, keyCode) => {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: keyCode })
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: keyCode })
  await sleep(200)
}
const type = async (text) => { await send("Input.insertText", { text }); await sleep(100) }
const storage = () => ev(`return await chrome.storage.local.get(null)`)

await send("Page.enable")
await send("Runtime.enable")
await send("Network.enable")
const requests = []
listeners.push((m) => { if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url) })
const errors = [] // uncaught exceptions and console.error calls on any page
listeners.push((m) => {
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "))
})
await size(1920, 1080)

const open = async () => {
  await send("Page.navigate", { url: "chrome://newtab/" })
  await sleep(1500)
}

const h = { send, ev, shot, size, click, clickSel, hover, key, type, storage, open, check, sleep, center, requests, errors, results, outDir }

const steps = (await import("./steps.mjs")).default
try {
  await steps(h)
} catch (e) {
  check("script error", false, e.stack)
} finally {
  const fails = results.filter((r) => !r.ok).length
  console.log(`\n${results.length - fails}/${results.length} checks passed`)
  ws.close()
  proc.kill()
  process.exit(fails ? 1 : 0)
}
