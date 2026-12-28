import { useNavigate } from 'react-router-dom'
import AppHeader from './AppHeader'

// Pages opened from the dashboard (Referrals, Profile, KYC): the app's header, then a
// back button and the page's title above its content.
export default function SubPageLayout({ title, subtitle, children }: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const navigate = useNavigate()

  return (
    <div className="min-h-dvh bg-surface-base flex flex-col w-full">
      <AppHeader />

      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 flex flex-col gap-4 safe-bottom">
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to dashboard"
            className="-ml-1.5 w-8 h-8 rounded-full flex items-center justify-center text-text-tertiary hover:text-text-primary flex-shrink-0"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0 pt-0.5">
            <h1 className="text-base font-semibold text-text-primary">{title}</h1>
            {subtitle && <p className="text-xs text-text-tertiary mt-0.5">{subtitle}</p>}
          </div>
        </div>

        {children}
      </div>
    </div>
  )
}
