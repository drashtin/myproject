# Secure Document Portal

A Next.js 14 (App Router, TypeScript) application that issues one-time, short-lived secure links to a document viewer that renders a PDF and an image inside HTML canvases (no `<iframe>`/`<embed>`), with a defense-in-depth set of client-side capture deterrents and a forensic watermark.

> **Important:** Read [SECURITY.md](SECURITY.md) before deploying. The protections here are deterrents — they make casual capture inconvenient and add watermarking, but they cannot block OS-level screenshots or screen recording.

---

## Quick start

```bash
# 1. Install deps
npm install

# 2. Configure environment
cp .env.local.example .env.local
# Edit .env.local — fill in GMAIL_APP_PASSWORD and JWT_SECRET (see below)

# 3. Dev
npm run dev
# → http://localhost:3000
```

---

## Required environment variables (`.env.local`)

| Var | Purpose |
| --- | --- |
| `GMAIL_USER` | Gmail address used as the SMTP sender. |
| `GMAIL_APP_PASSWORD` | 16-character Gmail **App Password** (NOT your account password). |
| `JWT_SECRET` | Random 64-character hex string used to sign JWTs. Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_BASE_URL` | Public origin of the app, used to build link URLs in emails. Defaults to `http://localhost:3000` in dev. |
| `RECIPIENT_EMAIL` | _Unused._ The access link is delivered to the email submitted in the form. Kept in the example file for backwards-compat; safe to remove. |
| `TOKEN_TTL_MINUTES` | Token lifetime in minutes. Default: `10`. |

### How to generate a Gmail App Password

1. Go to <https://myaccount.google.com> → **Security**.
2. Enable **2-Step Verification** (required for App Passwords).
3. Back on **Security**, open **App passwords** (search for it if not visible).
4. Pick app **Mail**, device **Other** → name it (e.g. `secure-portal`) → **Generate**.
5. Copy the 16-character password — paste it into `.env.local` as `GMAIL_APP_PASSWORD`. **Remove the spaces.**

---

## Architecture

```
app/
  page.tsx                     # Landing page (email form)
  EmailForm.tsx                # Client form component
  api/
    send/route.ts              # POST – validate, sign JWT, email link
    validate/route.ts          # POST – heartbeat JWT check (used by viewer)
  secure/[token]/
    page.tsx                   # Server component: verifies token + marks used
    SecureViewer.tsx           # Client viewer with capture deterrents
lib/
  mailer.ts                    # Nodemailer Gmail transporter + email template
  token.ts                     # JWT sign/verify helpers
  tokenStore.ts                # In-memory one-time-use tracker (TODO: Redis)
  rateLimit.ts                 # In-memory per-IP rate limiter (TODO: Redis)
public/
  sample.pdf                   # Placeholder PDF (replace for real content)
  sample-image.jpg             # Placeholder JPG (replace for real content)
```

### Flow

1. User submits email at `/` → `POST /api/send`.
2. Server validates email (zod), signs a JWT with `{ email, jti, iat }`, registers the `jti` in the in-memory token store with `{ used: false, expiresAt }`, and emails a link `${NEXT_PUBLIC_BASE_URL}/secure/${token}` **to the submitted email address** via Gmail SMTP.
3. The API **always returns 200** — even on invalid input — so the system never reveals whether an email is "valid" or "exists".
4. Recipient clicks the link → server component verifies the JWT and consults the token store. If valid: marks `jti` used **once**, renders `<SecureViewer>`. Otherwise renders a generic "Link expired or invalid" page.
5. `SecureViewer` (client) renders the PDF and image into `<canvas>` elements and applies all the deterrents described in `SECURITY.md`. Every 30s it pings `/api/validate` to detect JWT expiry; on failure it blanks and redirects.

---

## What it does NOT prevent

Read [SECURITY.md](SECURITY.md). The short version: nothing in this code can prevent a determined attacker from taking a phone photo of their screen or using an OS screenshot tool. The watermark exists so leaks are traceable.

---

## Production TODOs (left as comments)

- `lib/tokenStore.ts` → replace in-memory `Map` with Redis or Upstash. The current store resets on every restart and does not share across instances.
- `lib/rateLimit.ts` → same: use Redis for shared rate-limit state.
- Replace `public/sample.pdf` and `public/sample-image.jpg` with the real document(s). Consider serving them through a Next.js Route Handler that requires a valid JWT in a short-lived cookie or header, so the static URLs aren't fetchable without auth. (Currently they live under `/public` for simplicity.)
- Move from Gmail SMTP to a transactional provider (Postmark, SES, Resend) for production. Gmail has low quotas and surfaces deliverability issues.
- Add structured logging / audit trail.
- Add CAPTCHA on the form to slow automated abuse.

---

## 30-second test plan

After `npm run dev`:

1. Open <http://localhost:3000> on a desktop browser **and** narrow it to 360px width — form should be full-width, centered, no horizontal scroll.
2. Submit a valid email. Expect: success state ("A secure access link has been sent.") within a couple seconds, no leak of "email not found" type messages even if you submit something nonsense.
3. Check the inbox of the submitted address for `Secure Document Access Request — <submitted email>`. CTA button should be clearly visible.
4. Click the **Access Secure Document** button. Expect: the secure viewer loads the placeholder image (left/top) and the placeholder PDF (right/bottom), with the diagonal repeating watermark visible across the whole viewport.
5. Try: right-click (blocked), Ctrl/Cmd+S (blocked), F12 — opening DevTools should blank the viewer with "Developer tools detected".
6. Switch tabs — viewer blurs immediately, reveals on return.
7. Refresh the same link — it should now show "Link expired or invalid" because the token was consumed.
8. Submit the form 6 times rapidly — the 6th request should return HTTP 429.

> Build sanity: `npm run build` should complete without type errors.

---

## License

Internal/example use. No warranty.
