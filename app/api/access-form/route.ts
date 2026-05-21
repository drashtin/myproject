import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyToken } from '@/lib/token'
import { rateLimit } from '@/lib/rateLimit'
import { getTransporter, buildAccessFormEmail } from '@/lib/mailer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const Body = z.object({
  token: z.string().min(10).max(4096),
  fullName: z.string().trim().min(1).max(200),
  // New fields replacing old ones
  reasonForBlocking: z.string().trim().min(1).max(2000), // Q3
  talkToMrDK: z.string().trim().min(1).max(10), // Q4 (yes/no)
  talkDuration: z.string().trim().min(1).max(200), // Q6
  tellTruth: z.string().trim().min(1).max(10), // Q7 (yes/no)
  behaveSame: z.string().trim().min(1).max(10), // Q8 (yes/no)
  stopTalkingReason: z.string().trim().min(1).max(2000), // Q9a
  restartTalkingReason: z.string().trim().min(1).max(2000), // Q9b
  stayWithoutTalking: z.string().trim().min(1).max(10), // Q9c (yes/no)
  phone: z.string().trim().max(50).optional().default(''),
  acknowledged: z.literal(true),
})

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]!.trim()
  const real = req.headers.get('x-real-ip')
  if (real) return real
  return 'unknown'
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req)
  // Separate bucket from /api/send so legitimate form submissions are not
  // throttled by prior email-request activity from the same IP.
  const rl = rateLimit(`access-form:${ip}`)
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
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 })
  }

  const parsed = Body.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'invalid_body', detail: parsed.error.flatten() },
      { status: 400 },
    )
  }

  // The JWT is verified for signature + expiry only. The one-time-use guard
  // already fired when the secure page first rendered; the form submission
  // is expected to come from that legitimate session, not a fresh visit.
  const v = verifyToken(parsed.data.token)
  if (!v.ok) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }

  const submission = {
    fullName: parsed.data.fullName,
    email: v.payload.email, // trusted from JWT, not from the client body
    // New fields
    reasonForBlocking: parsed.data.reasonForBlocking,
    talkToMrDK: parsed.data.talkToMrDK,
    talkDuration: parsed.data.talkDuration,
    tellTruth: parsed.data.tellTruth,
    behaveSame: parsed.data.behaveSame,
    stopTalkingReason: parsed.data.stopTalkingReason,
    restartTalkingReason: parsed.data.restartTalkingReason,
    stayWithoutTalking: parsed.data.stayWithoutTalking,
    phone: parsed.data.phone ?? '',
    acknowledged: parsed.data.acknowledged,
    submittedAt: new Date().toISOString(),
    ip,
  }

  // Belt-and-braces: log the full submission server-side so if the SMTP send
  // fails on Netlify the data is recoverable from the function logs.
  console.log('[access-form] submission:', JSON.stringify(submission))

  try {
    const { subject, html, text } = buildAccessFormEmail(submission)
    const transporter = getTransporter()
    const to = process.env.ADMIN_EMAIL || process.env.GMAIL_USER
    if (!to) {
      throw new Error('No admin recipient configured (set ADMIN_EMAIL or GMAIL_USER)')
    }
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to,
      replyTo: submission.email,
      subject,
      html,
      text,
    })
  } catch (err) {
    console.error('[access-form] email failed:', err)
    return NextResponse.json(
      { ok: false, error: 'email_failed' },
      { status: 502 },
    )
  }

  return NextResponse.json({ ok: true })
}