'use client'

import { useState, FormEvent, ChangeEvent } from 'react'

interface Props {
  email: string
  token: string
}

type Status = 'idle' | 'submitting' | 'submitted' | 'error'

interface FormState {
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
}

// Options for Yes/No dropdowns
const YES_NO_OPTIONS = [
  { value: '', label: 'Select an option...' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const

export default function AccessForm({ email, token }: Props) {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>({
    fullName: '',
    email,
    reasonForBlocking: '', // Q3
    talkToMrDK: '', // Q4
    talkDuration: '', // Q6
    tellTruth: '', // Q7
    behaveSame: '', // Q8
    stopTalkingReason: '', // Q9a
    restartTalkingReason: '', // Q9b
    stayWithoutTalking: '', // Q9c
    phone: '',
    acknowledged: false,
  })

  function update<K extends keyof FormState>(key: K) {
    return (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const target = e.target as HTMLInputElement
      const value =
        target.type === 'checkbox' ? target.checked : target.value
      setForm((f) => ({ ...f, [key]: value }) as FormState)
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    const required: Array<{ key: keyof FormState; label: string }> = [
      { key: 'fullName', label: 'Full name' },
      { key: 'reasonForBlocking', label: 'Reason for blocking Mr. DK' },
      { key: 'talkToMrDK', label: 'Do you want to talk to Mr. DK or not?' },
      { key: 'talkDuration', label: 'How long you will speak with Mr. DK' },
      { key: 'tellTruth', label: 'Will you tell him the truth about everything he asks you?' },
      { key: 'behaveSame', label: 'Do you behave with Mr. DK the same way you behave with everyone else?' },
      { key: 'stopTalkingReason', label: 'Why do you talk to him for a few months/days and then suddenly stop talking for 6 months?' },
      { key: 'restartTalkingReason', label: 'After taking such a long break, why do you start messaging him again?' },
      { key: 'stayWithoutTalking', label: 'Can you really stay without talking to Mr. DK?' },
    ]
    for (const f of required) {
      if (!String(form[f.key]).trim()) {
        setError(`${f.label} is required.`)
        return
      }
    }
    if (!form.acknowledged) {
      setError('You must accept the confidentiality acknowledgment to continue.')
      return
    }

    setStatus('submitting')
    try {
      const res = await fetch('/api/access-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          fullName: form.fullName.trim(),
          reasonForBlocking: form.reasonForBlocking.trim(),
          talkToMrDK: form.talkToMrDK,
          talkDuration: form.talkDuration.trim(),
          tellTruth: form.tellTruth,
          behaveSame: form.behaveSame,
          stopTalkingReason: form.stopTalkingReason.trim(),
          restartTalkingReason: form.restartTalkingReason.trim(),
          stayWithoutTalking: form.stayWithoutTalking,
          phone: form.phone.trim(),
          acknowledged: form.acknowledged,
        }),
      })
      if (res.status === 429) {
        setStatus('error')
        setError('Too many requests. Please wait a moment and try again.')
        return
      }
      if (res.status === 401) {
        setStatus('error')
        setError('Your session has expired. Please request a new access link.')
        return
      }
      if (!res.ok) {
        setStatus('error')
        setError('Submission failed. Please try again.')
        return
      }
      setStatus('submitted')
    } catch {
      setStatus('error')
      setError('Network error. Please try again.')
    }
  }

  if (status === 'submitted') {
    return (
      <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
            <svg viewBox="0 0 20 20" className="w-6 h-6 text-emerald-600" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1.003 1.003 0 011.42-1.42L8.5 12.08l6.78-6.79a1 1 0 011.42 0z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-zinc-900">Thank you</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Your access request has been recorded. Our team will make every effort to ensure that the information you provided reaches the intended person successfully.
          </p>
        </div>
      </main>
    )
  }

  const disabled = status === 'submitting'

  return (
    <main className="min-h-screen w-full flex items-start justify-center px-4 py-8 sm:py-12 bg-zinc-50">
      <div className="w-full max-w-2xl">
        <header className="mb-6 sm:mb-8">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            This form has been generated by an AI.
          </h1>
          <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
            Please complete the form below so we can verify your request before granting document access.
            All fields marked with <span className="text-rose-600">*</span> are required.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-zinc-200 rounded-lg shadow-sm p-5 sm:p-7 space-y-5"
          noValidate
        >
          {/* 1. Full Name */}
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-zinc-800">
              Full name <span className="text-rose-600">*</span>
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              value={form.fullName}
              onChange={update('fullName')}
              disabled={disabled}
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            />
          </div>

          {/* 2. Email (read-only, from JWT) */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-zinc-800">
              Email address <span className="text-rose-600">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              readOnly
              className="mt-1.5 block w-full rounded-md border border-zinc-200 bg-zinc-100 px-3 py-2.5 text-base text-zinc-700 cursor-not-allowed"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Pre-filled from your access link and cannot be changed.
            </p>
          </div>

          {/* 3. Reason for Blocking (Replaces Organization) */}
          <div>
            <label htmlFor="reasonForBlocking" className="block text-sm font-medium text-zinc-800">
              Mr. DK told you to remove it, but you directly blocked it — give me a reason for that. <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="reasonForBlocking"
              name="reasonForBlocking"
              required
              rows={3}
              value={form.reasonForBlocking}
              onChange={update('reasonForBlocking')}
              disabled={disabled}
              placeholder="Please explain your reason..."
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100 resize-y"
            />
          </div>

          {/* 4. Talk to Mr. DK? (Replaces Job Title) */}
          <div>
            <label htmlFor="talkToMrDK" className="block text-sm font-medium text-zinc-800">
              Do you want to talk to Mr. DK or not? Let me know. <span className="text-rose-600">*</span>
            </label>
            <select
              id="talkToMrDK"
              name="talkToMrDK"
              required
              value={form.talkToMrDK}
              onChange={update('talkToMrDK')}
              disabled={disabled}
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            >
              {YES_NO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Phone (Optional) */}
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-zinc-800">
              Phone number <span className="text-zinc-400 font-normal">(optional)</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={update('phone')}
              disabled={disabled}
              placeholder="+1 555 123 4567"
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            />
          </div>

          {/* 6. Talk Duration (Replaces Country) */}
          <div>
            <label htmlFor="talkDuration" className="block text-sm font-medium text-zinc-800">
              If you are going to talk to Mr. DK, let me know how long you will speak with him. <span className="text-rose-600">*</span>
            </label>
            <input
              id="talkDuration"
              name="talkDuration"
              type="text"
              required
              value={form.talkDuration}
              onChange={update('talkDuration')}
              disabled={disabled}
              placeholder="e.g., 10 minutes, 1 hour, etc."
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            />
          </div>

          {/* 7. Tell Truth (Replaces Purpose) */}
          <div>
            <label htmlFor="tellTruth" className="block text-sm font-medium text-zinc-800">
              And if you continue talking to Mr. DK, will you tell him the truth about everything he asks you? <span className="text-rose-600">*</span>
            </label>
            <select
              id="tellTruth"
              name="tellTruth"
              required
              value={form.tellTruth}
              onChange={update('tellTruth')}
              disabled={disabled}
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            >
              {YES_NO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 8. Behave Same (Replaces Referral Source) */}
          <div>
            <label htmlFor="behaveSame" className="block text-sm font-medium text-zinc-800">
              Do you behave with Mr. DK the same way you behave with everyone else? <span className="text-rose-600">*</span>
            </label>
            <select
              id="behaveSame"
              name="behaveSame"
              required
              value={form.behaveSame}
              onChange={update('behaveSame')}
              disabled={disabled}
              className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
            >
              {YES_NO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 9. New Questions about Mr. DK */}
          <div className="space-y-5 border-t border-zinc-200 pt-5">
            <h3 className="text-md font-medium text-zinc-900">Additional Questions</h3>
            
            {/* Q9a */}
            <div>
              <label htmlFor="stopTalkingReason" className="block text-sm font-medium text-zinc-800">
                Why do you talk to him for a few months or days and then suddenly stop talking for 6 months? <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="stopTalkingReason"
                name="stopTalkingReason"
                required
                rows={3}
                value={form.stopTalkingReason}
                onChange={update('stopTalkingReason')}
                disabled={disabled}
                placeholder="Please explain..."
                className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100 resize-y"
              />
            </div>

            {/* Q9b */}
            <div>
              <label htmlFor="restartTalkingReason" className="block text-sm font-medium text-zinc-800">
                After taking such a long break, why do you start messaging him again? <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="restartTalkingReason"
                name="restartTalkingReason"
                required
                rows={3}
                value={form.restartTalkingReason}
                onChange={update('restartTalkingReason')}
                disabled={disabled}
                placeholder="Please explain..."
                className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder-zinc-400 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100 resize-y"
              />
            </div>

            {/* Q9c */}
            <div>
              <label htmlFor="stayWithoutTalking" className="block text-sm font-medium text-zinc-800">
                Tell me honestly — can you really stay without talking to Mr. DK? <span className="text-rose-600">*</span>
              </label>
              <select
                id="stayWithoutTalking"
                name="stayWithoutTalking"
                required
                value={form.stayWithoutTalking}
                onChange={update('stayWithoutTalking')}
                disabled={disabled}
                className="mt-1.5 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:bg-zinc-100"
              >
                {YES_NO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 10. Confidentiality acknowledgment (moved from 9 to 10) */}
          <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.acknowledged}
                onChange={update('acknowledged')}
                disabled={disabled}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500"
              />
              <span className="text-sm text-zinc-800 leading-relaxed">
                <strong className="font-semibold">Confidentiality acknowledgment</strong>
                <span className="text-rose-600"> *</span>
                <br />
                I agree to keep all documents confidential and will not share, screenshot, or distribute them
                without prior written consent.
              </span>
            </label>
          </div>

          {error && (
            <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={disabled}
              className="w-full inline-flex items-center justify-center rounded-md bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {disabled ? (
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
                  Submitting…
                </>
              ) : (
                'Submit request'
              )}
            </button>
            <p className="mt-3 text-center text-xs text-zinc-400">
              Your information is collected only for verification of this access request.
            </p>
          </div>
        </form>
      </div>
    </main>
  )
}