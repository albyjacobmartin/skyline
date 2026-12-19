// Run: npm test
import assert from "node:assert/strict"
import test from "node:test"

import { coverScale } from "./wallpaper.ts"

test("coverScale shrinks a big photo just enough to cover the screen, and never enlarges", () => {
  assert.equal(coverScale(5000, 3300, 1920, 1080), 1920 / 5000, "wide screen: width decides")
  assert.equal(coverScale(3000, 4000, 1920, 1080), 1920 / 3000, "portrait photo: still covers the width")
  assert.equal(coverScale(8000, 2000, 1920, 1080), 1080 / 2000, "panorama: height decides")
  assert.equal(coverScale(1600, 900, 1920, 1080), 1, "smaller than the screen: kept as is")
})
