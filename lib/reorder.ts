/** A copy of the list with the item at `from` moved to `to`. */
export function move<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  copy.splice(to, 0, ...copy.splice(from, 1))
  return copy
}

/** Index of the slot centre nearest to (x, y). Works across wrapped rows. */
export function nearest(slots: { x: number; y: number }[], x: number, y: number): number {
  let best = 0
  let bestDist = Infinity
  slots.forEach((s, i) => {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  })
  return best
}
