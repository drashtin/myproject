import EmailForm from '../EmailForm'

export const metadata = {
  robots: { index: false, follow: false },
  title: 'Request secure document access',
}

export default function RequestAccessPage() {
  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            Request secure document access
          </h1>
          <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
            Enter your email. We&apos;ll send a one-time access link that
            expires in 1 hour.
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-lg shadow-sm p-5 sm:p-6">
          <EmailForm />
        </div>
        <p className="mt-6 text-center text-xs text-zinc-400">
          Links are single-use. Do not share them.
        </p>
      </div>
    </main>
  )
}
