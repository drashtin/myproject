import jwt from 'jsonwebtoken'
import crypto from 'crypto'

const SECRET = process.env.JWT_SECRET || ''
const TTL_MINUTES = Number(process.env.TOKEN_TTL_MINUTES || 60)

export interface TokenPayload {
  email: string
  jti: string
  iat: number
}

export function signToken(email: string): { token: string; jti: string; expiresAt: number } {
  if (!SECRET) {
    throw new Error('JWT_SECRET is not configured')
  }
  const jti = crypto.randomUUID()
  const iat = Math.floor(Date.now() / 1000)
  const expiresAt = (iat + TTL_MINUTES * 60) * 1000
  const token = jwt.sign({ email, jti, iat }, SECRET, {
    expiresIn: `${TTL_MINUTES}m`,
  })
  return { token, jti, expiresAt }
}

export type VerifyResult =
  | { ok: true; payload: TokenPayload }
  | { ok: false; reason: 'expired' | 'invalid' }

export function verifyToken(token: string): VerifyResult {
  if (!SECRET) {
    return { ok: false, reason: 'invalid' }
  }
  try {
    const decoded = jwt.verify(token, SECRET) as TokenPayload
    if (!decoded.email || !decoded.jti) {
      return { ok: false, reason: 'invalid' }
    }
    return { ok: true, payload: decoded }
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return { ok: false, reason: 'expired' }
    }
    return { ok: false, reason: 'invalid' }
  }
}
