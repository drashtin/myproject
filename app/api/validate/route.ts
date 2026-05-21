import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyToken } from '@/lib/token'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const Body = z.object({
  token: z.string().min(10).max(4096),
})

// This endpoint is used by an already-opened viewer to confirm its session is
// still valid (heartbeat). We deliberately do NOT check the "used" flag here,
// because a legitimate viewer marks the token used at first server render. We
// only need to know whether the JWT is still cryptographically valid AND has
// not expired. The one-time-use guard runs once, on the page server component.
export async function POST(req: NextRequest) {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ ok: false, reason: 'invalid' }, { status: 400 })
  }

  const parsed = Body.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, reason: 'invalid' }, { status: 400 })
  }

  const v = verifyToken(parsed.data.token)
  if (!v.ok) {
    return NextResponse.json({ ok: false, reason: v.reason })
  }
  return NextResponse.json({ ok: true })
}
