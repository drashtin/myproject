'use client'

import { useState, FormEvent } from 'react'

type Status = 'idle' | 'submitting' | 'sent' | 'error'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function EmailForm() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setError('Please enter a valid email address.')
      return
    }

    setStatus('submitting')
    try {
      const res = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      })
      if (res.status === 429) {
        setStatus('error')
        setError('Too many requests. Please try again later.')
        return
      }
      if (!res.ok) {
        setStatus('error')
        setError('Something went wrong. Please try again.')
        return
      }
      setStatus('sent')
    } catch {
      setStatus('error')
      setError('Network error. Please try again.')
    }
  }

  if (status === 'sent') {
    return (
      <div role="status" className="text-center py-2">
        <div className="mx-auto w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-3">
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="w-5 h-5 text-emerald-600"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1.003 1.003 0 011.42-1.42L8.5 12.08l6.78-6.79a1 1 0 011.42 0z"
              clipRule="evenodd"
            />
          </svg>
        </div>
        <p className="text-sm font-medium text-zinc-900">
          A secure access link has been sent.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Check the inbox. The link expires in 1 hour.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label htmlFor="email" className="block text-sm font-medium text-zinc-700">
        Email address
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={status === 'submitting'}
        placeholder="you@example.com"
        className="mt-2 block w-full rounded-md border border-zinc-300 bg-white px-3 py-3 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
        style={{ fontSize: '16px', minHeight: '44px' }}
      />
      {error && (
        <p className="mt-2 text-xs text-rose-600" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === 'submitting'}
        className="mt-4 w-full inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
        style={{ minHeight: '44px' }}
      >
        {status === 'submitting' ? (
          <>
            <svg
              className="animate-spin mr-2 h-4 w-4 text-white"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
              />
            </svg>
            Sending…
          </>
        ) : (
          'Send'
        )}
      </button>
    </form>
  )
}
