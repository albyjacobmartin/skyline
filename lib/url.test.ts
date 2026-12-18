// Run: npm test (Node's built-in runner, no dependencies)
import assert from "node:assert/strict"
import test from "node:test"

import { hostName, normalizeUrl } from "./url.ts"

test("normalizeUrl", () => {
  assert.equal(normalizeUrl("notion.so"), "https://notion.so/")
  assert.equal(normalizeUrl("  http://example.com/a?b=1 "), "http://example.com/a?b=1")
  assert.equal(normalizeUrl("HTTPS://Mail.Google.com"), "https://mail.google.com/")
  assert.equal(normalizeUrl("notion.so:8080/x"), "https://notion.so:8080/x")
  for (const bad of ["", "   ", "notion", "localhost", "javascript:alert(1)", "mailto:a", "ftp://x.com", "a b.com"])
    assert.equal(normalizeUrl(bad), null, bad)
})

test("hostName strips www", () => {
  assert.equal(hostName("https://www.youtube.com/"), "youtube.com")
  assert.equal(hostName("https://claude.ai/"), "claude.ai")
})
