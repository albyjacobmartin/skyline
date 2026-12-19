// Run: npm test
import assert from "node:assert/strict"
import test from "node:test"

import { move, nearest } from "./reorder.ts"

test("move shifts the others aside, both directions and the ends", () => {
  assert.deepEqual(move(["a", "b", "c", "d"], 2, 0), ["c", "a", "b", "d"])
  assert.deepEqual(move(["a", "b", "c", "d"], 0, 3), ["b", "c", "d", "a"])
  assert.deepEqual(move(["a", "b", "c"], 1, 1), ["a", "b", "c"])
})

test("nearest picks the closest slot, including on a wrapped second row", () => {
  // Two rows of three, 118px apart horizontally, 90px vertically.
  const slots = [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 3) * 118, y: Math.floor(i / 3) * 90 }))
  assert.equal(nearest(slots, 10, 5), 0)
  assert.equal(nearest(slots, 125, 80), 4)
  assert.equal(nearest(slots, 400, 200), 5, "far past the end lands on the last slot")
})
