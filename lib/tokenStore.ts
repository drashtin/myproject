// TODO: Replace this in-memory store with Redis/Upstash in production.
// In-memory state is reset on every server restart, will not work across
// multiple server instances, and leaks memory over time without GC.

interface TokenRecord {
  used: boolean
  expiresAt: number
}

const store = new Map<string, TokenRecord>()

const GC_INTERVAL_MS = 60_000
let gcStarted = false

function startGcOnce() {
  if (gcStarted) return
  gcStarted = true
  setInterval(() => {
    const now = Date.now()
    for (const [jti, rec] of store.entries()) {
      if (rec.expiresAt < now) store.delete(jti)
    }
  }, GC_INTERVAL_MS).unref?.()
}

export function registerToken(jti: string, expiresAt: number): void {
  startGcOnce()
  store.set(jti, { used: false, expiresAt })
}

export type TokenStatus =
  | { ok: true }
  | { ok: false; reason: 'unknown' | 'used' | 'expired' }

export function checkToken(jti: string): TokenStatus {
  const rec = store.get(jti)
  if (!rec) return { ok: false, reason: 'unknown' }
  if (rec.expiresAt < Date.now()) return { ok: false, reason: 'expired' }
  if (rec.used) return { ok: false, reason: 'used' }
  return { ok: true }
}

export function markUsed(jti: string): void {
  const rec = store.get(jti)
  if (rec) {
    rec.used = true
    store.set(jti, rec)
  }
}
