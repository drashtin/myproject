# Security model

This document describes what the secure viewer **does** prevent, what it **does not** prevent, and the threat model it assumes. Be honest with yourself and your stakeholders before relying on it.

---

## The hard truth, stated plainly

> **Screenshots and screen recording at the OS level cannot be blocked by any website.** This system makes casual capture inconvenient and adds forensic watermarking, but determined capture is always possible.

That means:

- A user can press **Print Screen / Cmd+Shift+4 / Win+Shift+S / Snipping Tool** on their own machine and the browser cannot stop them.
- A user can take a **photo of their screen with a phone**. There is no software defense against this.
- A user can use **OS-level screen recording** (QuickTime, OBS, Loom, Windows Game Bar) and capture full-resolution video.
- A motivated attacker can reverse-engineer the client and pull image / PDF bytes out of memory.

Anyone who tells you otherwise is selling you something.

---

## What this codebase **does** do

It raises the cost of casual exfiltration and produces evidence that survives a screenshot.

### Server-side guarantees

- **Single-use tokens.** A token's `jti` is consumed on first server render. A refresh on the same URL renders the generic "Link expired or invalid" page.
- **Short JWT TTL** (`TOKEN_TTL_MINUTES`, default 10). Re-validated by the client every 30s.
- **No enumeration.** `/api/send` always returns HTTP 200 regardless of whether the email is valid, malformed, or rate-limited (rate-limit returns 429). The success message in the UI is identical for every submission.
- **Email subject sanitization.** CR/LF and control characters are stripped before interpolation to defeat header-injection via the form.
- **Per-IP rate limit** on `/api/send` — 5 requests / 15 minutes.
- **Response headers** on `/secure/*`: `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, restrictive `Content-Security-Policy`, `X-Content-Type-Options: nosniff`.
- **`robots: noindex`** so secure URLs and the landing page are not indexed.
- **No source maps in production** (`productionBrowserSourceMaps: false`).

### Client-side deterrents (in `SecureViewer.tsx`)

| # | Deterrent | What it blocks | What it does not block |
|---|---|---|---|
| 1 | `onContextMenu` prevented | Right-click "Save as…" / inspect-element menu | Keyboard / DevTools shortcuts |
| 2 | Keyboard shortcut blocker | F12, Ctrl/Cmd+Shift+I/J/C, Ctrl/Cmd+U, Ctrl/Cmd+S, Ctrl/Cmd+P, PrintScreen | OS-level shortcuts (Cmd+Shift+4 on macOS, Win+Shift+S on Windows) |
| 3 | DevTools size heuristic | Docked DevTools (the panel shifts viewport size) | Undocked / separate-window DevTools, remote debugging |
| 4 | Blur on focus loss / tab hidden / mouse-leave | Casual peeking, side-by-side capture tools previewing | Determined screen recorders, OS-level capture before blur fires |
| 5 | `user-select: none` / `-webkit-user-drag` / `-webkit-touch-callout` | Drag-out of an image, text-selection copy | Browser DevTools defeating CSS |
| 6 | `@media print { display:none }` | Ctrl/Cmd+P prints a blank page | OS print-to-PDF that bypasses the page CSS in some configurations |
| 7 | Image loaded as blob → canvas, `<img>` removed | "Save image as", direct DOM URL access | Reading the canvas via DevTools (it's still bitmap pixels in memory) |
| 8 | PDF rendered into canvas via pdfjs-dist; blob URLs revoked | Sniffing the PDF URL out of network tools (URL is the static path, but the rendered bytes don't sit behind a navigable URL after render) | Re-fetching `/sample.pdf` directly until it's protected by an authenticated route |
| 9 | Diagonal repeating watermark with email + ISO timestamp | Anonymous leaks (every screenshot carries the identifier) | Capture itself — the watermark is forensic, not preventive |
| 10 | `pictureInPictureElement` polling + `visibilitychange` listener | Some screen-share / PiP indicators | `getDisplayMedia()` capture in general — there is no reliable API to detect it |
| 11 | 30-second `/api/validate` heartbeat | A window left open past JWT expiry | A capture that completes within the first 30s |
| 12 | `productionBrowserSourceMaps: false` | Easy source readability | A determined attacker reading the compiled bundle |
| 13 | `selectstart` JS handler | Programmatic selection via scripts that bypass CSS | DevTools |

---

## Threat model

These protections target **the casual or curious recipient**: someone who clicks a link, looks at the document, and might be tempted to "just save the PDF" or "send a copy to a colleague". For that audience this system raises the bar significantly: there is no obvious "download" button, the document is not a fetchable URL after rendering, and any screenshot they take is watermarked with their email.

These protections **do not** target a **sophisticated, motivated attacker** with their own machine and OS-level capture tools. If your threat model includes that adversary, a web viewer is the wrong control surface — you need a managed-device DRM solution (and even those are routinely broken).

---

## Forensic value of the watermark

The diagonal watermark contains:

- The recipient's email (the address that was submitted to the form).
- An ISO-8601 timestamp captured when the viewer mounted.

If a leaked screenshot or photo of the screen surfaces, you can read the watermark off it and trace it back to the specific request. This is the **single most valuable** protection in the file. Make sure the watermark is dense enough that no screenshot region can be cropped clean of it — adjust the cell grid in `SecureViewer.tsx` if you need more density.

---

## Hardening recommendations before production use

1. **Serve `sample.pdf` and `sample-image.jpg` from an authenticated route**, not `/public`. Today they're statically fetchable by anyone who knows the URL. Move them under `app/api/asset/[name]/route.ts` and require a short-lived viewer cookie set by the secure page, or stream the bytes directly into the canvas via a server action.
2. **Replace the in-memory `tokenStore` and `rateLimit`** with Redis/Upstash so they survive restarts and work across replicas.
3. **Move off Gmail SMTP** for production. Use Postmark / SES / Resend with DKIM + SPF + DMARC properly configured.
4. **Add CAPTCHA** (hCaptcha or Turnstile) on the form to slow automated abuse.
5. **Audit logging**: persist every issued token, every consumption, every failed validation — to a separate store with retention.
6. **Consider managed-device DRM** if your actual threat model includes determined exfiltration.
