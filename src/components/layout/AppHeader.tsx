import { Link, useLocation } from 'react-router-dom'

// The app's top bar: the name (back to the dashboard) and the profile button.
// Shared by the dashboard and every page opened from it.
export default function AppHeader() {
  const onProfile = useLocation().pathname === '/profile'

  return (
    <div className="bg-surface-1 border-b border-border safe-top relative z-20">
      <div className="px-4 md:px-6 pt-4 pb-3 flex items-center justify-between">
        <Link to="/" className="text-base font-medium uppercase tracking-wider text-text-primary">
          Fronet Financier
        </Link>
        <Link
          to="/profile"
          aria-label="Open profile"
          aria-current={onProfile ? 'page' : undefined}
          className={[
            'w-7 h-7 rounded-full border bg-surface-2 flex items-center justify-center',
            onProfile ? 'border-brand text-brand' : 'border-border text-text-secondary',
          ].join(' ')}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.25} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5z" />
          </svg>
        </Link>
      </div>
    </div>
  )
}
