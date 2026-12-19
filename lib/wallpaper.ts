// The wallpaper lives in IndexedDB: chrome.storage is too small for photos.
export type Wallpaper = { blob: Blob; lum: number }

function tx(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("skyline", 1)
    req.onupgradeneeded = () => req.result.createObjectStore("kv")
    req.onsuccess = () => {
      const db = req.result
      const store = db.transaction("kv", mode).objectStore("kv")
      db.close() // takes effect once that transaction finishes, so no connection stays open to block a future upgrade
      resolve(store)
    }
    req.onerror = () => reject(req.error)
  })
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// chrome.storage answers in about 1 ms and IndexedDB in about 25, so this flag lets the default photo skip IndexedDB.
// Set before a save and cleared after a delete, so a failed write can only cost a wasted read, never hide a photo.
const FLAG = "customWallpaper"
const flag = (on: boolean) => chrome.storage.local.set({ [FLAG]: on })

export async function loadWallpaper() {
  if ((await chrome.storage.local.get(FLAG))[FLAG] === false) return undefined
  const w = (await done((await tx("readonly")).get("wallpaper"))) as Wallpaper | undefined
  if (!w) await flag(false) // also covers installs from before the flag
  return w
}

export const saveWallpaper = async (w: Wallpaper) => {
  await flag(true)
  await done((await tx("readwrite")).put(w, "wallpaper"))
}

export const clearWallpaper = async () => {
  await done((await tx("readwrite")).delete("wallpaper"))
  await flag(false)
}

/** Scale that makes w x h just cover W x H, or 1 when it is already no bigger than that. */
export const coverScale = (w: number, h: number, W: number, H: number) => Math.min(1, Math.max(W / w, H / h))

/**
 * A photo bigger than the screen, shrunk to just cover it: a 5000x3300 camera photo took 87 ms to decode on
 * every new tab, its 1920x1267 copy 9. Rejects if the file isn't a decodable image.
 * shortcut: sized for the screen it was picked on; pick it again after moving to a sharper screen.
 */
export async function fitToScreen(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" })
  const k = coverScale(bmp.width, bmp.height, screen.width * devicePixelRatio, screen.height * devicePixelRatio)
  if (k === 1 || file.type === "image/gif") { // a GIF keeps its animation
    bmp.close()
    return file
  }
  const canvas = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  const ctx = canvas.getContext("2d")!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  // JPEG decodes about 3x faster than WebP; WebP for other types keeps any transparency, which JPEG would turn black.
  return canvas.convertToBlob({ type: file.type === "image/jpeg" ? "image/jpeg" : "image/webp", quality: 0.9 })
}

/** Average perceived luminance (0 to 1) of the image, sampled at 16x16. Rejects if the file isn't a decodable image. */
export async function luminance(blob: Blob): Promise<number> {
  const bmp = await createImageBitmap(blob, { resizeWidth: 16, resizeHeight: 16, resizeQuality: "medium" })
  const ctx = new OffscreenCanvas(16, 16).getContext("2d")!
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const d = ctx.getImageData(0, 0, 16, 16).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
  return sum / 255 / 256
}
