// TODO: Replace with Redis/Upstash in production. In-memory state does not
// share across instances and resets on restart.

interface Bucket {
  count: number
  windowStart: number
}

const WINDOW_MS = 15 * 60 * 1000
const MAX_PER_WINDOW = 5

const buckets = new Map<string, Bucket>()

const GC_INTERVAL_MS = 5 * 60 * 1000
let gcStarted = false
function startGcOnce() {
  if (gcStarted) return
  gcStarted = true
  setInterval(() => {
    const now = Date.now()
    for (const [k, b] of buckets.entries()) {
      if (now - b.windowStart > WINDOW_MS) buckets.delete(k)
    }
  }, GC_INTERVAL_MS).unref?.()
}

export function rateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  startGcOnce()
  const now = Date.now()
  const b = buckets.get(key)
  if (!b || now - b.windowStart > WINDOW_MS) {
    buckets.set(key, { count: 1, windowStart: now })
    return { allowed: true }
  }
  if (b.count >= MAX_PER_WINDOW) {
    const retryAfterSec = Math.ceil((b.windowStart + WINDOW_MS - now) / 1000)
    return { allowed: false, retryAfterSec }
  }
  b.count += 1
  return { allowed: true }
}
