// Run: npm test
import assert from "node:assert/strict"
import test from "node:test"

import { analyze, inkBox, layout } from "./icon.ts"

/** 64x64 RGBA image; paint(x, y) returns [r, g, b, a] or null for transparent. */
function image(paint: (x: number, y: number) => number[] | null) {
  const d = new Uint8ClampedArray(64 * 64 * 4)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const p = paint(x + 0.5, y + 0.5)
    if (p) d.set(p, (y * 64 + x) * 4)
  }
  return analyze(d, 64, 64)
}
const side = (a: ReturnType<typeof analyze>) => { const l = layout(a)!; return Math.max(a.box!.w, a.box!.h) * l.scale }
const RED = [229, 72, 77, 255]

test("full square lands near 26px, circle near 30px", () => {
  assert.ok(Math.abs(side(image((x, y) => (x > 16 && x < 48 && y > 16 && y < 48 ? RED : null))) - 26) < 0.5)
  const circle = side(image((x, y) => ((x - 32) ** 2 + (y - 32) ** 2 < 32 ** 2 ? RED : null)))
  assert.ok(circle > 28.5 && circle < 30.5, `circle ${circle}`)
})

test("longest side is clamped to 20..34", () => {
  assert.equal(Math.round(side(image((x, y) => (y > 24 && y < 40 ? RED : null)))), 34) // wide bar
  assert.equal(Math.round(side(image((x, y) => ((x - 32) ** 2 + (y - 32) ** 2 < 31 ** 2 && (x - 32) ** 2 + (y - 32) ** 2 > 29 ** 2 ? RED : null)))), 34) // thin ring
})

test("big transparent padding is cropped away", () => {
  assert.ok(Math.abs(side(image((x, y) => (x > 28 && x < 36 && y > 28 && y < 36 ? RED : null))) - 26) < 0.5)
})

test("optical centre: halfway between box centre and centre of mass", () => {
  // L-shape: mass sits low-left of the box centre, so the drawing shifts up-right
  const a = image((x, y) => (x > 8 && x < 56 && y > 8 && y < 56 && (x < 20 || y > 44) ? RED : null))
  const l = layout(a)!
  assert.ok(l.centre.x < 32 && l.centre.y > 32)
  const [x, y, w, h] = inkBox(a, l)
  assert.ok(x + w / 2 > 32 && y + h / 2 < 32, "ink box centre moves opposite to the mass")
})

test("dark monochrome turns white, dark colourful gets a plate, light stays plain", () => {
  assert.equal(layout(image(() => [21, 21, 21, 255]))!.mode, "white")
  assert.equal(layout(image((x) => (x < 32 ? [26, 42, 108, 255] : [107, 15, 26, 255])))!.mode, "plate")
  assert.equal(layout(image(() => RED))!.mode, "plain")
  assert.equal(layout(image(() => [255, 0, 0, 255]))!.mode, "plain", "pure red is bright, not dark")
  const plate = image((x, y) => (y > 8 && y < 56 ? [26, 42, 108, 255] : null))
  assert.ok(Math.abs(side(plate) - 28) < 0.01, "plate logo fits 38 - 2*5")
})

test("glow is the main colour, brightened; grey logos have none", () => {
  // Mostly red with a small blue corner: red wins, and comes out at full strength.
  assert.deepEqual(image((x, y) => (x < 12 && y < 12 ? [40, 80, 220, 255] : [115, 36, 38, 255])).glow, [255, 80, 84])
  // Three equal colours in different hue buckets: one is picked whole, never a muddy mix.
  const multi = image((x) => (x < 21 ? [234, 67, 53, 255] : x < 42 ? [52, 168, 83, 255] : [66, 133, 244, 255])).glow!
  assert.ok([[255, 73, 58], [79, 255, 126], [69, 139, 255]].some((c) => c.every((v, i) => Math.abs(v - multi[i]) <= 1)), String(multi))
  assert.equal(image(() => [21, 21, 21, 255]).glow, null)
  assert.equal(image(() => [200, 200, 200, 255]).glow, null)
})

test("no visible pixels gives no layout", () => {
  assert.equal(layout(image(() => [0, 0, 0, 10])), null)
})
