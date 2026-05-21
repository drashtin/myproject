import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { signToken } from '@/lib/token'
import { rateLimit } from '@/lib/rateLimit'
import { getTransporter, buildAccessEmail } from '@/lib/mailer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const Body = z.object({
  email: z.string().trim().email().max(254),
})

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]!.trim()
  const real = req.headers.get('x-real-ip')
  if (real) return real
  return 'unknown'
}

// Derive the public base URL without hardcoding a localhost port. On Netlify
// the port is assigned dynamically and the platform injects URL / DEPLOY_URL /
// DEPLOY_PRIME_URL automatically; locally we fall back to the request host.
function getBaseUrl(req: NextRequest): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.URL ||
    process.env.DEPLOY_PRIME_URL ||
    process.env.DEPLOY_URL
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  const host = req.headers.get('host')
  if (host) {
    const proto = req.headers.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')
    return `${proto}://${host}`
  }
  return 'https://drashtin.in'
}

function genericOk() {
  // Always return 200 to avoid leaking whether the email exists or was valid.
  return NextResponse.json({ ok: true })
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req)
  const rl = rateLimit(ip)
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec ?? 60) } },
    )
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return genericOk()
  }

  const parsed = Body.safeParse(raw)
  if (!parsed.success) {
    return genericOk()
  }

  const submittedEmail = parsed.data.email

  try {
    const ttlMinutes = Number(process.env.TOKEN_TTL_MINUTES || 60)
    const { token } = signToken(submittedEmail)

    const baseUrl = getBaseUrl(req)
    const secureUrl = `${baseUrl}/secure/${encodeURIComponent(token)}`

    const { subject, html, text } = buildAccessEmail({
      submittedEmail,
      secureUrl,
      ttlMinutes,
    })

    const transporter = getTransporter()
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: submittedEmail,
      subject,
      html,
      text,
    })
  } catch (err) {
    // Log server-side, but never leak details. Still respond 200.
    console.error('[/api/send] failure:', err)
  }

  return genericOk()
}
