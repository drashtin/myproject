'use client'

// IMPORTANT: The protections below are deterrents only. OS-level screenshots
// and screen recordings cannot be blocked by any website. This file makes
// casual capture inconvenient and adds forensic watermarking; a determined
// attacker can still capture the content. See SECURITY.md.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { StaticImageData } from 'next/image'

interface Props {
  image: string | StaticImageData
  pdf: string
  watermark: string
  token: string
}

function toUrl(src: string | StaticImageData): string {
  return typeof src === 'string' ? src : src.src
}

type Reveal =
  | { hidden: false }
  | { hidden: true; reason: 'devtools' | 'blur' | 'capture' | 'invalid' }

// In dev mode we deliberately disable the protections that block DevTools
// (keyboard shortcuts, the outerWidth/innerWidth detection loop, and the
// blur-on-focus-loss overlay). This is so the developer can inspect the
// viewer, test responsiveness, and use device emulation without the viewer
// blanking itself. In production these are re-enabled.
const DEV_MODE = process.env.NODE_ENV === 'development'

export default function SecureViewer({ image, pdf, watermark, token }: Props) {
  const router = useRouter()
  const viewerRef = useRef<HTMLDivElement | null>(null)
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const pdfContainerRef = useRef<HTMLDivElement | null>(null)
  const [reveal, setReveal] = useState<Reveal>({ hidden: false })
  const [pdfPages, setPdfPages] = useState<number>(0)
  const [pdfReady, setPdfReady] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [imageReady, setImageReady] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  // Acknowledgement gate: the viewer is blurred and the document is not
  // revealed until the user confirms they will not screenshot/record. On
  // decline we render the same "expired" UI as the server's invalid-token
  // path so the experience matches the link-expired branch.
  const [confirmed, setConfirmed] = useState(false)
  const [declined, setDeclined] = useState(false)
  // mountedAt MUST be set client-side only — using it during SSR produces a
  // different timestamp than hydration and causes a React hydration error.
  const [mountedAt, setMountedAt] = useState<string>('')
  useEffect(() => {
    setMountedAt(new Date().toISOString())
  }, [])

  // ---- 1) Block right-click handled inline via onContextMenu on viewer ----

  // ---- 2) Block keyboard shortcuts ----
  useEffect(() => {
    if (DEV_MODE) return // allow F12 / Ctrl+Shift+I / Ctrl+U etc. in dev
    const onKey = (e: KeyboardEvent) => {
      const k = e.key
      const ctrlOrMeta = e.ctrlKey || e.metaKey
      // F12
      if (k === 'F12') {
        e.preventDefault()
        return
      }
      // PrintScreen — can't actually block on most OSes; best-effort hide
      if (k === 'PrintScreen') {
        e.preventDefault()
        setReveal({ hidden: true, reason: 'capture' })
        setTimeout(() => setReveal({ hidden: false }), 1500)
        return
      }
      if (ctrlOrMeta && e.shiftKey && ['I', 'i', 'J', 'j', 'C', 'c'].includes(k)) {
        e.preventDefault()
        return
      }
      if (ctrlOrMeta && ['U', 'u', 'S', 's', 'P', 'p'].includes(k)) {
        e.preventDefault()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---- 3) DevTools detection (heuristic) ----
  useEffect(() => {
    if (DEV_MODE) return // don't blank the viewer when DevTools is open in dev
    const id = setInterval(() => {
      const wDiff = window.outerWidth - window.innerWidth
      const hDiff = window.outerHeight - window.innerHeight
      if (wDiff > 160 || hDiff > 160) {
        setReveal((prev) => (prev.hidden ? prev : { hidden: true, reason: 'devtools' }))
      } else {
        setReveal((prev) =>
          prev.hidden && prev.reason === 'devtools' ? { hidden: false } : prev,
        )
      }
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // ---- 4) Blur on focus loss / tab hidden / mouseleave ----
  useEffect(() => {
    if (DEV_MODE) return // detached DevTools steals focus; skip blur in dev
    const blurOn = () =>
      setReveal((prev) => (prev.hidden ? prev : { hidden: true, reason: 'blur' }))
    const restoreFromBlur = () =>
      setReveal((prev) =>
        prev.hidden && prev.reason === 'blur' ? { hidden: false } : prev,
      )

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') blurOn()
      else restoreFromBlur()
    }
    const onWindowBlur = () => blurOn()
    const onWindowFocus = () => restoreFromBlur()
    const onDocMouseLeave = (e: MouseEvent) => {
      // Only fire when leaving the document boundary
      if (!e.relatedTarget && (e as MouseEvent).clientY <= 0) blurOn()
    }
    const onDocMouseEnter = () => restoreFromBlur()

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('focus', onWindowFocus)
    document.documentElement.addEventListener('mouseleave', onDocMouseLeave)
    document.documentElement.addEventListener('mouseenter', onDocMouseEnter)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('focus', onWindowFocus)
      document.documentElement.removeEventListener('mouseleave', onDocMouseLeave)
      document.documentElement.removeEventListener('mouseenter', onDocMouseEnter)
    }
  }, [])

  // ---- 7) Load image as blob -> canvas, remove original <img> ----
  useEffect(() => {
    let cancelled = false
    let blobUrl: string | null = null
    async function load() {
      try {
        const res = await fetch(toUrl(image), { credentials: 'omit' })
        const blob = await res.blob()
        blobUrl = URL.createObjectURL(blob)
        const bitmap = await createImageBitmap(blob)
        if (cancelled) return
        const canvas = imageCanvasRef.current
        if (!canvas) return
        const dpr = window.devicePixelRatio || 1
        const containerWidth = canvas.parentElement?.clientWidth || 600
        const ratio = bitmap.width > 0 ? containerWidth / bitmap.width : 1
        const cssW = Math.min(bitmap.width, containerWidth)
        const cssH = Math.round(bitmap.height * ratio)
        canvas.style.width = cssW + 'px'
        canvas.style.height = cssH + 'px'
        canvas.width = Math.round(cssW * dpr)
        canvas.height = Math.round(cssH * dpr)
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.drawImage(bitmap, 0, 0, cssW, cssH)
        bitmap.close()
        setImageReady(true)
      } catch (err) {
        console.warn('image render failed', err)
        setImageError(err instanceof Error ? err.message : 'Failed to load image')
      } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl)
      }
    }
    load()
    return () => {
      cancelled = true
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [image])

  // ---- 8) PDF rendering with pdfjs-dist into canvases. URL revoked after load. ----
  useEffect(() => {
    let cancelled = false
    let blobUrl: string | null = null
    async function renderPdf() {
      try {
        const pdfjs = await import('pdfjs-dist')
        // The worker is copied to /public/pdf.worker.min.mjs by the build setup.
        // Do NOT use `import '...?url'` here — Next.js webpack does not honor
        // the `?url` suffix the way Vite does; it resolves to the module object
        // and breaks pdfjs's worker setup.
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

        const res = await fetch(pdf, { credentials: 'omit' })
        const buf = await res.arrayBuffer()
        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) })
        const doc = await loadingTask.promise
        if (cancelled) return
        setPdfPages(doc.numPages)
        const container = pdfContainerRef.current
        if (!container) return
        container.innerHTML = ''
        const dpr = window.devicePixelRatio || 1
        const containerWidth = container.clientWidth || 600

        for (let p = 1; p <= doc.numPages; p++) {
          if (cancelled) break
          const page = await doc.getPage(p)
          const viewportBase = page.getViewport({ scale: 1 })
          const scale = containerWidth / viewportBase.width
          const viewport = page.getViewport({ scale })

          const canvas = document.createElement('canvas')
          canvas.style.display = 'block'
          canvas.style.width = viewport.width + 'px'
          canvas.style.height = viewport.height + 'px'
          canvas.style.margin = '0 auto 12px auto'
          canvas.style.maxWidth = '100%'
          canvas.width = Math.round(viewport.width * dpr)
          canvas.height = Math.round(viewport.height * dpr)
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          await page.render({ canvasContext: ctx, viewport }).promise
          container.appendChild(canvas)
        }
        setPdfReady(true)
      } catch (err) {
        console.warn('pdf render failed', err)
        setPdfError(err instanceof Error ? err.message : 'Failed to render PDF')
      } finally {
        // Revoke any temporary blob URL referencing the PDF bytes.
        if (blobUrl) URL.revokeObjectURL(blobUrl)
      }
    }
    renderPdf()
    return () => {
      cancelled = true
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [pdf])

  // ---- 10) Screen Capture API detection (best-effort, unreliable) ----
  useEffect(() => {
    const onVisibility = () => {
      // visibility change can correlate with starting a capture dialog
      // but is also fired for tab switches — we already handle blur there.
    }
    const id = setInterval(() => {
      try {
        if ((document as Document).pictureInPictureElement) {
          setReveal((prev) => (prev.hidden ? prev : { hidden: true, reason: 'capture' }))
        }
      } catch {
        /* ignore */
      }
    }, 1500)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  // ---- 11) Re-validate token every 30s ----
  // /api/validate is intentionally a JWT-only check (no "used" flag check) so
  // the legitimate viewer is not kicked. This catches the "window left open
  // past expiry" case and any signature tampering.
  useEffect(() => {
    let cancelled = false
    const ping = async () => {
      try {
        const res = await fetch('/api/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
          cache: 'no-store',
        })
        const data = (await res.json()) as { ok: boolean }
        if (cancelled) return
        if (!data.ok) {
          setReveal({ hidden: true, reason: 'invalid' })
          setTimeout(() => router.replace('/'), 800)
        }
      } catch {
        /* network blip — ignore */
      }
    }
    const id = setInterval(ping, 30_000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [token, router])

  // ---- 13) Disable text selection inside the viewer (JS backup) ----
  const onSelectStart = useCallback((e: Event) => {
    e.preventDefault()
  }, [])
  useEffect(() => {
    const v = viewerRef.current
    if (!v) return
    v.addEventListener('selectstart', onSelectStart)
    return () => v.removeEventListener('selectstart', onSelectStart)
  }, [onSelectStart])

  // ---- 9) Watermark — SVG tile used as a repeating background.
  // The previous implementation rendered ~180 hand-positioned spans that
  // covered only the first ~1620px of the viewer; long PDFs (10+ pages,
  // 8000px+ tall) ran off the bottom of the watermarked area. A tiled SVG
  // background scales with the container's natural height regardless of
  // how many PDF pages get rendered.
  const watermarkText = 'CONFIDENTIAL'
  const watermarkTile = useMemo(() => {
    // Dense tile: small footprint so the text repeats tightly across the viewport.
    const tileW = 130
    const tileH = 60
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${tileW}' height='${tileH}' viewBox='0 0 ${tileW} ${tileH}'>
      <g font-family='system-ui,-apple-system,Segoe UI,Roboto,sans-serif' font-size='13' font-weight='600' letter-spacing='1' fill='rgba(24,24,27,0.16)'>
        <text x='${tileW / 4}' y='${tileH * 0.35}' text-anchor='middle' transform='rotate(-30 ${tileW / 4} ${tileH * 0.35})'>${watermarkText}</text>
        <text x='${(tileW * 3) / 4}' y='${tileH * 0.85}' text-anchor='middle' transform='rotate(-30 ${(tileW * 3) / 4} ${tileH * 0.85})'>${watermarkText}</text>
      </g>
    </svg>`
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
  }, [])

  if (declined) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center">
          <h1 className="text-2xl font-semibold text-zinc-900">Link expired or invalid</h1>
          <p className="mt-2 text-sm text-zinc-500">
            This access link is no longer valid. Please request a new one.
          </p>
        </div>
      </main>
    )
  }

  const blurred = reveal.hidden || !confirmed
  const hidden = reveal.hidden
  const hiddenMessage =
    reveal.hidden && reveal.reason === 'devtools'
      ? 'Developer tools detected. Content hidden.'
      : reveal.hidden && reveal.reason === 'capture'
        ? 'Capture activity detected. Content hidden.'
        : reveal.hidden && reveal.reason === 'invalid'
          ? 'Session ended. Redirecting…'
          : 'Window focus lost. Content hidden.'

  return (
    <div
      ref={viewerRef}
      onContextMenu={DEV_MODE ? undefined : (e) => e.preventDefault()}
      className="relative min-h-screen w-full bg-zinc-50"
      style={{
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        // @ts-expect-error legacy vendor prop
        WebkitUserDrag: 'none',
      }}
    >
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-zinc-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="w-4 h-4 text-zinc-700 shrink-0"
            fill="currentColor"
          >
            <path d="M10 2a4 4 0 00-4 4v2H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-1V6a4 4 0 00-4-4zm-2 6V6a2 2 0 114 0v2H8z" />
          </svg>
          <div className="text-sm font-semibold text-zinc-900 truncate">Secure Viewer</div>
          <span className="hidden sm:inline-block text-[10px] uppercase tracking-wide font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 ml-1">
            One-time link
          </span>
        </div>
        <div className="text-xs text-zinc-500 truncate max-w-[55%]" title={watermark}>
          {watermark}
        </div>
      </header>

      <div
        className={`relative ${blurred ? 'pointer-events-none' : ''} viewer-scroll`}
        style={{
          filter: blurred ? 'blur(24px)' : 'none',
          transition: 'filter 150ms ease-out',
        }}
      >
        <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 py-4 sm:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-6">
            <section className="lg:col-span-2">
              <div className="rounded-lg border border-zinc-200 bg-white shadow-sm overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-100">
                  <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Image
                  </div>
                  <div
                    className={`text-xs ${imageError ? 'text-rose-600' : 'text-zinc-400'
                      }`}
                  >
                    {imageError ? 'Failed' : imageReady ? 'Loaded' : 'Loading…'}
                  </div>
                </div>
                <div className="relative bg-zinc-50 flex items-center justify-center min-h-[260px] p-4">
                  {!imageReady && !imageError && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-4 rounded-md bg-zinc-200/70 animate-pulse"
                    />
                  )}
                  {imageError && (
                    <div className="relative max-w-xs text-center px-4">
                      <div className="text-xs font-medium text-rose-700">
                        Could not load image
                      </div>
                      <div className="mt-1 text-[11px] text-rose-500 break-all">
                        {imageError}
                      </div>
                    </div>
                  )}
                  <canvas
                    ref={imageCanvasRef}
                    aria-label="Secure image"
                    className="relative block max-w-full rounded-sm shadow-sm"
                    style={{
                      imageRendering: 'auto',
                      opacity: imageReady ? 1 : 0,
                      transition: 'opacity 150ms ease-out',
                    }}
                  />
                </div>
              </div>
            </section>
            <section className="lg:col-span-3">
              <div className="rounded-lg border border-zinc-200 bg-white shadow-sm overflow-hidden">
                <div className="sticky top-14 z-10 bg-white/95 backdrop-blur flex items-center justify-between px-4 py-2.5 border-b border-zinc-100">
                  <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Document
                  </div>
                  <div
                    className={`text-xs ${pdfError ? 'text-rose-600' : 'text-zinc-400'
                      }`}
                  >
                    {pdfError
                      ? 'Failed'
                      : pdfReady
                        ? `${pdfPages} page${pdfPages === 1 ? '' : 's'}`
                        : 'Loading…'}
                  </div>
                </div>
                <div className="relative bg-zinc-50 p-4 min-h-[360px]">
                  {!pdfReady && !pdfError && (
                    <div aria-hidden="true" className="space-y-3">
                      <div className="h-6 w-1/2 rounded bg-zinc-200/70 animate-pulse" />
                      <div className="h-4 w-full rounded bg-zinc-200/60 animate-pulse" />
                      <div className="h-4 w-11/12 rounded bg-zinc-200/60 animate-pulse" />
                      <div className="h-4 w-10/12 rounded bg-zinc-200/60 animate-pulse" />
                      <div className="h-4 w-9/12 rounded bg-zinc-200/60 animate-pulse" />
                      <div className="h-4 w-full rounded bg-zinc-200/60 animate-pulse" />
                      <div className="h-4 w-8/12 rounded bg-zinc-200/60 animate-pulse" />
                    </div>
                  )}
                  {pdfError && (
                    <div className="text-center px-4 py-10">
                      <div className="text-xs font-medium text-rose-700">
                        Could not render document
                      </div>
                      <div className="mt-1 text-[11px] text-rose-500 break-all">
                        {pdfError}
                      </div>
                    </div>
                  )}
                  <div
                    ref={pdfContainerRef}
                    aria-label="Secure PDF"
                    style={{ opacity: pdfReady ? 1 : 0, transition: 'opacity 150ms ease-out' }}
                  />
                </div>
              </div>
            </section>
          </div>

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 border-t border-zinc-200 pt-3">
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Session active</span>
            </div>
            <div className="truncate" title={watermarkText}>
              {mountedAt ? `Opened ${mountedAt}` : ''}
            </div>
            <div>Do not share screenshots. All views are watermarked.</div>
          </footer>
        </div>

        {/* ---- 9) Diagonal watermark overlay (tiled SVG, grows with content) ---- */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            pointerEvents: 'none',
            backgroundImage: watermarkTile,
            backgroundRepeat: 'repeat',
            backgroundSize: '130px 60px',
          }}
        />
      </div>

      {hidden && confirmed && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-900/70 backdrop-blur-sm px-4"
        >
          <div className="max-w-sm w-full rounded-md bg-white border border-zinc-200 p-5 text-center shadow-lg">
            <h2 className="text-sm font-semibold text-zinc-900">Content hidden</h2>
            <p className="mt-1 text-xs text-zinc-500">{hiddenMessage}</p>
          </div>
        </div>
      )}

      {!confirmed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-desc"
          className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-900/70 backdrop-blur-sm px-4"
        >
          <div className="max-w-sm w-full rounded-lg bg-white border border-zinc-200 p-6 text-center shadow-xl">
            <div className="mx-auto w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mb-3">
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="w-5 h-5 text-amber-600"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M8.485 2.495a1.75 1.75 0 013.03 0l6.28 10.86A1.75 1.75 0 0116.28 16H3.72a1.75 1.75 0 01-1.515-2.645l6.28-10.86zM10 7a.75.75 0 01.75.75v3a.75.75 0 01-1.5 0v-3A.75.75 0 0110 7zm0 7a1 1 0 100-2 1 1 0 000 2z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <h2 id="confirm-title" className="text-sm font-semibold text-zinc-900">
              Warning
            </h2>
            <p id="confirm-desc" className="mt-2 text-sm text-zinc-600 leading-relaxed">
              This is a confidential page. Screenshots and screen recordings are not allowed.
              Please note that this site will never ask for your personal phone number,
              email password, or any kind of OTP. For your security and privacy, do not
              attempt to capture screenshots or record videos of this page.
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Do you agree to continue?
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmed(true)}
                className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setDeclined(true)}
                className="inline-flex items-center justify-center rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
