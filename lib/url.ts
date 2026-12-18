/** Returns a normalized http(s) URL, or null if the input isn't a web address with a dotted hostname. */
export function normalizeUrl(input: string): string | null {
  const s = input.trim()
  if (!s) return null
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    return u.hostname.includes(".") ? u.href : null
  } catch {
    return null
  }
}

export const hostName = (url: string) => new URL(url).hostname.replace(/^www\./, "")
