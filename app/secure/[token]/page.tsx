import { verifyToken } from '@/lib/token'
import AccessForm from './AccessForm'

export const dynamic = 'force-dynamic'

interface Params {
  params: { token: string }
}

function ExpiredPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <h1 className="text-2xl font-semibold text-zinc-900">Link expired or invalid</h1>
        <p className="mt-2 text-sm text-zinc-500">
           This access link is no longer valid. Please contact the admin via email
          to request a new access link. The admin will provide a new link as soon
          as possible. Please note that this process may take some time, so we
          kindly ask for your patience.
        </p>
      </div>
    </main>
  )
}

export default function SecurePage({ params }: Params) {
  const rawToken = decodeURIComponent(params.token)
  const v = verifyToken(rawToken)
  if (!v.ok) {
    return <ExpiredPage />
  }
  return <AccessForm email={v.payload.email} token={rawToken} />
}

export const metadata = {
  robots: { index: false, follow: false },
  title: 'Access Request',
}
