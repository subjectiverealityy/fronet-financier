import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useDashboardStore } from '@/store/dashboardStore'
import { useAuthStore } from '@/store/authStore'
import { useNavigate } from 'react-router-dom'
import { cn, formatKobo, formatNaira, formatMoney, koboToNaira, nairaToKobo } from '@/lib/utils'
import { cancelPayout, getMyPayouts, requestPayout } from '@/lib/api'
import { useInvestorDashboard } from '@/hooks/useInvestorDashboard'
import { usePositions } from '@/hooks/usePositions'
import type { Kobo } from '@/types'
import PayoutModal, { PendingPayoutModal } from './PayoutModal'
import { fixedReturnEarned, payoutSummary } from './positions'

const RANGE_OPTIONS = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '3m', label: 'Last 3 months' },
  { id: '6m', label: 'Last 6 months' },
  { id: '1y', label: 'Last 1 year' },
  { id: 'custom', label: 'Custom range' },
] as const

// ─── PeriodSelector ──────────────────────────────────────────────────────────

export function PeriodSelector() {
  const {
    selectedRange,
    customStartDate,
    customEndDate,
    setSelectedRange,
    setCustomStartDate,
    setCustomEndDate,
  } = useDashboardStore()

  return (
    <div className="flex flex-col gap-2 mt-2.5 md:mt-0 md:items-end">
      <div className="flex flex-wrap gap-2">
        {RANGE_OPTIONS.map((range) => (
          <button
            key={range.id}
            type="button"
            onClick={() => setSelectedRange(range.id)}
            className={`rounded-pill border px-2.5 py-1 text-xs transition-colors ${
              selectedRange === range.id
                ? 'border-brand/40 bg-brand/10 text-brand'
                : 'border-border bg-surface-2 text-text-secondary'
            }`}
          >
            {range.label}
          </button>
        ))}
      </div>

      {selectedRange === 'custom' && (
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-pill border border-border bg-surface-2 px-2.5 py-1 text-xs text-text-secondary">
            <span>From</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-transparent text-text-primary outline-none"
            />
          </label>
          <label className="flex items-center gap-2 rounded-pill border border-border bg-surface-2 px-2.5 py-1 text-xs text-text-secondary">
            <span>To</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-transparent text-text-primary outline-none"
            />
          </label>
        </div>
      )}

    </div>
  )
}

export default PeriodSelector

// ─── KPIStrip ────────────────────────────────────────────────────────────────

type EarningsPeriod = 'all-time' | 'month'

const EARNINGS_PERIODS: { id: EarningsPeriod; label: string }[] = [
  { id: 'all-time', label: 'All time' },
  { id: 'month', label: 'This month' },
]

export function KPIStrip() {
  const navigate = useNavigate()
  const { selectedView, activeTab, setActiveTab } = useDashboardStore()
  // The Deployments tab has no deployment picker, so there the card covers everything.
  const view = activeTab === 'deployments' ? 'all' : selectedView
  const [period, setPeriod] = useState<EarningsPeriod>('all-time')
  const portfolio = useInvestorDashboard().data?.portfolio
  const { positions, hasPositions, isSuccess } = usePositions()
  // A new investor who has not funded anything yet.
  const isNew = isSuccess && !hasPositions
  // Earnings from the investor's positions (one deployment, or all): revenue share
  // earned, plus fixed-return returns now due to them (not principal).
  const inView = <T extends { deployment_id: string }>(list: T[]) =>
    list.filter((p) => view === 'all' || p.deployment_id === view)
  const viewPositions = { revenue_share: inView(positions.revenue_share), fixed_return: inView(positions.fixed_return) }
  const now = new Date()
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const positionEarnings =
    viewPositions.revenue_share.reduce(
      (sum, p) => sum + (period === 'month' ? p.earnings_this_month : p.earnings_to_date),
      0,
    ) +
    viewPositions.fixed_return.reduce(
      (sum, i) => sum + fixedReturnEarned(i, period === 'month' ? thisMonth : undefined),
      0,
    )
  // The all-deployments figures come from the backend's portfolio when it loads.
  const useBackend = view === 'all' && !!portfolio
  const earnings =
    useBackend && period === 'all-time'
      ? formatMoney(Number(portfolio.distribution_paid) + Number(portfolio.distribution_available), portfolio.currency)
      : formatNaira(koboToNaira(positionEarnings)) // positions hold kobo

  // Total invested, paid out and next payout, for the same deployments as the earnings.
  const summary = payoutSummary(viewPositions, now)
  // Sample data is all NGN; totals across currencies would need splitting.
  const currency = positions.revenue_share[0]?.currency ?? positions.fixed_return[0]?.currency ?? 'NGN'
  const stats = [
    {
      label: 'Total invested',
      value: useBackend
        ? formatMoney(portfolio.confirmed_investment_amount, portfolio.currency)
        : formatKobo(summary.invested, currency),
    },
    {
      label: 'Paid out',
      value: useBackend ? formatMoney(portfolio.distribution_paid, portfolio.currency) : formatKobo(summary.paidOut, currency),
    },
    {
      label: 'Next payout',
      value: summary.next ? formatDate(summary.next.date) : '—',
      note: summary.next
        ? `${formatKobo(summary.next.amount, currency)}${summary.next.estimate ? ' earned so far' : ''}`
        : undefined,
    },
  ]

  return (
    <div className="flex flex-col gap-2">
      {/* Earnings card, with the payout card and referrals link below it (to its right on wider screens) */}
      <div className="flex flex-col md:flex-row gap-2">
        {/* Earnings highlight */}
        <div className="min-w-0 md:flex-1 rounded-card border border-brand/25 bg-gradient-to-br from-brand/20 via-brand/10 to-brand/5 p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wider text-text-primary whitespace-nowrap">
              Your earnings
            </p>
            {!isNew && <div className="flex flex-shrink-0 rounded-pill bg-black/25 p-0.5" role="group" aria-label="Earnings period">
              {EARNINGS_PERIODS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={period === option.id}
                  onClick={() => setPeriod(option.id)}
                  className={cn(
                    'rounded-pill px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                    period === option.id ? 'bg-text-primary text-black' : 'text-text-primary/70 hover:text-text-primary'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>}
          </div>
          <div className="min-w-0">
            <p className="text-3xl font-semibold text-text-primary truncate">{earnings}</p>
            {isNew ? (
              <p className="text-xs text-text-secondary mt-1">
                You have not funded a deployment yet.{' '}
                <button type="button" onClick={() => setActiveTab('deployments')} className="text-brand font-medium">
                  Browse deployments →
                </button>
              </p>
            ) : view === 'all' && (
              <p className="text-xs text-text-secondary mt-1">Across all your deployments</p>
            )}
          </div>

          {!isNew && (
            <dl className="grid grid-cols-3 gap-3 border-t border-brand/20 pt-3">
              {stats.map((stat) => (
                <div key={stat.label} className="min-w-0">
                  <dt className="text-xs text-text-secondary truncate">{stat.label}</dt>
                  <dd className="mt-0.5 text-sm sm:text-base font-semibold text-text-primary truncate" title={stat.value}>
                    {stat.value}
                  </dd>
                  {stat.note && <dd className="text-xs text-text-tertiary leading-snug">{stat.note}</dd>}
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="flex flex-col gap-2 md:w-72 md:flex-shrink-0">
          {/* Hidden: payouts are automatic for now (paid on each payout date, no request
              needed). To let investors request payouts instead, uncomment this line. */}
          {/* {!isNew && <PayoutBanner />} */}
          {/* Link to the referrals page, where the marketplace banner used to be. */}
          <PageLinkBanner title="Referrals" subtitle="Share your code to earn 5%" onClick={() => navigate('/referrals')} />
        </div>
      </div>
    </div>
  )
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })

// ─── PayoutBanner ────────────────────────────────────────────────────────────

// Requests a payout of the investor's available balance, across all their
// deployments. Styled like the referrals link below it. One request at a time:
// while one is pending, tapping shows it and lets the investor cancel it.
// Not shown while payouts are automatic (see KPIStrip); exported so it stays compiled.
export function PayoutBanner() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { positions } = usePositions()
  const portfolio = useInvestorDashboard().data?.portfolio
  // The amount being requested, kept while the dialog is open: once the request is
  // saved the available balance drops to zero, but the confirmation shows this.
  const [requesting, setRequesting] = useState<Kobo | null>(null)
  const [showingPending, setShowingPending] = useState(false)
  const { data: payouts = [] } = useQuery({
    queryKey: ['payouts', user?.id],
    queryFn: getMyPayouts,
    enabled: !!user,
  })
  const pending = payouts.find((p) => p.status === 'pending')

  const summary = payoutSummary(positions)
  // Released to the investor so far, less what has been paid and what is already requested.
  const released = portfolio
    ? nairaToKobo(Number(portfolio.distribution_paid) + Number(portfolio.distribution_available))
    : summary.released
  const paidOut = portfolio ? nairaToKobo(Number(portfolio.distribution_paid)) : summary.paidOut
  const available = Math.max(0, released - paidOut - (pending?.amount ?? 0))
  const currency = positions.revenue_share[0]?.currency ?? positions.fixed_return[0]?.currency ?? 'NGN'

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['payouts'] })
  const request = useMutation({ mutationFn: (amount: Kobo) => requestPayout(amount, currency), onSuccess: refresh })
  const cancel = useMutation({ mutationFn: (id: number) => cancelPayout(id), onSuccess: refresh })

  const banner = pending
    ? {
        title: 'Payout requested',
        subtitle: formatKobo(pending.amount, pending.currency),
        onClick: () => setShowingPending(true),
      }
    : available > 0
      ? { title: 'Request payout', subtitle: `${formatKobo(available, currency)} available`, onClick: () => setRequesting(available) }
      : { title: 'Request payout', subtitle: 'Nothing is available to pay out yet', onClick: undefined }

  return (
    <>
      <PageLinkBanner
        title={banner.title}
        subtitle={banner.subtitle}
        onClick={banner.onClick}
        icon={
          // Cash
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
        }
      />
      <PayoutModal
        open={requesting !== null}
        amount={requesting ?? 0}
        currency={currency}
        onClose={() => setRequesting(null)}
        onConfirm={() => request.mutateAsync(requesting ?? 0)}
      />
      <PendingPayoutModal
        payout={showingPending ? pending ?? null : null}
        onClose={() => setShowingPending(false)}
        onCancelRequest={async (id) => {
          await cancel.mutateAsync(id)
          setShowingPending(false)
        }}
      />
    </>
  )
}

// ─── PageLinkBanner ──────────────────────────────────────────────────────────

const GIFT_ICON = (
  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
)

// A tappable row on the dashboard (referrals, payouts). Deliberately quieter than the
// earnings card beside it. Without onClick it shows greyed out and does nothing.
function PageLinkBanner({ title, subtitle, onClick, icon = GIFT_ICON }: {
  title: string
  subtitle: string
  onClick?: () => void
  icon?: ReactNode // the <path> of a 24×24 outline icon
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="w-full md:flex-1 rounded-card border border-border bg-surface-2 px-4 py-3 flex items-center gap-3 text-left transition-colors hover:border-border-strong active:scale-[0.99] disabled:opacity-50 disabled:cursor-default disabled:hover:border-border disabled:active:scale-100"
    >
      <span className="w-8 h-8 rounded-full bg-brand/15 flex items-center justify-center flex-shrink-0">
        <svg className="w-4 h-4 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.25} aria-hidden="true">
          {icon}
        </svg>
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary truncate">{title}</p>
        <p className="text-xs text-text-tertiary mt-0.5 truncate">{subtitle}</p>
      </div>
      <svg className="w-4 h-4 text-text-tertiary flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  )
}
