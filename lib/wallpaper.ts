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

export const loadWallpaper = async () =>
  (await done((await tx("readonly")).get("wallpaper"))) as Wallpaper | undefined

export const saveWallpaper = async (w: Wallpaper) => {
  await done((await tx("readwrite")).put(w, "wallpaper"))
}

export const clearWallpaper = async () => {
  await done((await tx("readwrite")).delete("wallpaper"))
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
