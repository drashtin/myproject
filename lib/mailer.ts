import nodemailer, { Transporter } from 'nodemailer'

let cached: Transporter | null = null

export function getTransporter(): Transporter {
  if (cached) return cached
  const user = process.env.GMAIL_USER
  const pass = process.env.GMAIL_APP_PASSWORD
  if (!user || !pass) {
    throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD must be set')
  }
  cached = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  })
  return cached
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Strip header-injection characters: CR, LF, and any control chars.
// Used for the subject line where the submitted email is interpolated.
function sanitizeForHeader(s: string): string {
  return s.replace(/[\r\n\t\0\x00-\x1F\x7F]/g, '').slice(0, 254)
}

export function buildAccessEmail(opts: {
  submittedEmail: string
  secureUrl: string
  ttlMinutes: number
}): { subject: string; html: string; text: string } {
  const safeEmail = sanitizeForHeader(opts.submittedEmail)
  const subject = `Secure Document Access Request — ${safeEmail}`
  const escapedEmail = escapeHtml(safeEmail)
  const escapedUrl = escapeHtml(opts.secureUrl)

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Secure Document Access</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f4f5;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e4e4e7;border-radius:8px;">
            <tr>
              <td style="padding:24px 24px 8px 24px;">
                <h1 style="margin:0 0 8px 0;font-size:18px;font-weight:600;color:#18181b;line-height:1.4;">Your secure document access link</h1>
                <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#3f3f46;">
                  You requested secure document access for
                  <strong style="color:#18181b;">${escapedEmail}</strong>.
                  Use the button below to open the document in your browser.
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:8px 24px 8px 24px;">
                <!--[if mso]>
                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${escapedUrl}" style="height:44px;v-text-anchor:middle;width:260px;" arcsize="14%" stroke="f" fillcolor="#18181b">
                  <w:anchorlock/>
                  <center style="color:#ffffff;font-family:Segoe UI,Arial,sans-serif;font-size:14px;font-weight:600;">Access Secure Document</center>
                </v:roundrect>
                <![endif]-->
                <!--[if !mso]><!-- -->
                <a href="${escapedUrl}"
                   style="display:inline-block;padding:14px 22px;background:#18181b;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;line-height:1;">
                  Access Secure Document
                </a>
                <!--<![endif]-->
              </td>
            </tr>
            <tr>
              <td style="padding:8px 24px 24px 24px;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#71717a;">
                  This link expires in <strong>${opts.ttlMinutes} minutes</strong> and works only once.
                  If you did not expect this request, you can safely ignore this message.
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0 0;font-size:11px;color:#a1a1aa;">Sent by Secure Document Portal</p>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const text = `Your secure document access link

You requested secure document access for ${safeEmail}.

Open the link below to view the document (expires in ${opts.ttlMinutes} minutes, one-time use):

${opts.secureUrl}

If you did not make this request, you can safely ignore this message.`

  return { subject, html, text }
}

export interface AccessFormSubmission {
  fullName: string
  email: string
  reasonForBlocking: string
  talkToMrDK: string
  talkDuration: string
  tellTruth: string
  behaveSame: string
  stopTalkingReason: string
  restartTalkingReason: string
  stayWithoutTalking: string
  phone: string
  acknowledged: boolean
  submittedAt: string
  ip: string
}

// Builds the admin-notification email for an access-form submission.
// All interpolated strings are HTML-escaped; the subject is header-sanitized.
export function buildAccessFormEmail(s: AccessFormSubmission): {
  subject: string
  html: string
  text: string
} {
  const safeName = sanitizeForHeader(s.fullName || 'unknown')
  const safeEmail = sanitizeForHeader(s.email || 'unknown')
  const subject = `New Access Request — ${safeName} (${safeEmail})`

  const rows: Array<[string, string]> = [
    ['Full name', s.fullName],
    ['Email', s.email],
    ['Phone', s.phone || '—'],
    ['Reason for blocking Mr. DK', s.reasonForBlocking],
    ['Do you want to talk to Mr. DK?', s.talkToMrDK],
    ['How long will you speak with Mr. DK?', s.talkDuration],
    ['Will you tell him the truth?', s.tellTruth],
    ['Do you behave the same with him as with others?', s.behaveSame],
    ['Why stop talking for ~6 months?', s.stopTalkingReason],
    ['Why start messaging again after a break?', s.restartTalkingReason],
    ['Can you really stay without talking to Mr. DK?', s.stayWithoutTalking],
    ['Confidentiality acknowledged', s.acknowledged ? 'Yes' : 'No'],
    ['Submitted at', s.submittedAt],
    ['Submitter IP', s.ip],
  ]

  const tableRows = rows
    .map(
      ([k, v]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e4e4e7;font-size:12px;color:#52525b;white-space:nowrap;vertical-align:top;width:35%;">
            ${escapeHtml(k)}
          </td>
          <td style="padding:8px 12px;border-bottom:1px solid #e4e4e7;font-size:13px;color:#18181b;white-space:pre-wrap;word-break:break-word;">
            ${escapeHtml(v ?? '')}
          </td>
        </tr>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>New access request</title></head>
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f4f5;padding:24px 0;">
      <tr><td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;width:100%;background:#ffffff;border:1px solid #e4e4e7;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:20px 24px;border-bottom:1px solid #e4e4e7;">
              <h1 style="margin:0;font-size:16px;font-weight:600;color:#18181b;">New access-request submission</h1>
              <p style="margin:4px 0 0 0;font-size:12px;color:#71717a;">Submitted via the secure-document portal.</p>
            </td>
          </tr>
          <tr><td>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${tableRows}</table>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  const text =
    `New access-request submission\n\n` +
    rows.map(([k, v]) => `${k}: ${v ?? ''}`).join('\n')

  return { subject, html, text }
}
