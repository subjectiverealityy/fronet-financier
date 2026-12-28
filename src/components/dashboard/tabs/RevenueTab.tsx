import { useState } from 'react'
import { Card, CardHeader, Dot, StatusBadge, ViewAllFooter } from '@/components/ui'
import { formatNaira, formatNairaFull, formatGB, formatKobo, koboToNaira } from '@/lib/utils'
// Investment summary (hidden): restore with formatMoney above and this import.
// import { useInvestorDashboard } from '@/hooks/useInvestorDashboard'
import type { FixedReturnInvestment, FixedReturnPayment, FixedReturnStatus, RevenueSharePosition } from '@/types'
import { useDashboardStore } from '@/store/dashboardStore'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { getMyReferrals } from '@/lib/api'
import { usePositions } from '@/hooks/usePositions'
import ResaleModal, { type ResalePosition } from '../ResaleModal'
import {
  PAYOUT_EVERY_DAYS,
  PAYOUT_WITHIN_BUSINESS_DAYS,
  RESALE,
  REVENUE_SHARE_TERM_MONTHS,
  fixedReturnReferencePrice,
  monthsHeld,
  nextRevenueSharePayout,
  revenueShareReferencePrice,
  revenueShareSellerFeePct,
} from '../positions'

// ─── Revenue Tab ─────────────────────────────────────────────────────────────

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })

// Hidden: the payment structure says two months of data is too little to promise a
// yield, so the yield and projection placeholders are off. To restore, uncomment
// these and the metrics grid in the revenue share card.
// const PLACEHOLDER_METRICS = {
//   netIncome: formatNaira(326400),
//   netYield: '13.1%',
//   projectedYield: '15.8%',
//   projectedReturn3y: formatNaira(1180000),
// }
//
// const REVENUE_SHARE_METRICS = [
//   { label: 'Net income', value: PLACEHOLDER_METRICS.netIncome },
//   { label: 'Net % yield', value: PLACEHOLDER_METRICS.netYield },
//   { label: 'Projected annualized yield', value: PLACEHOLDER_METRICS.projectedYield },
//   { label: 'Projected return over 36 months', value: PLACEHOLDER_METRICS.projectedReturn3y },
// ]

function revenueShareResale(position: RevenueSharePosition): ResalePosition {
  const held = monthsHeld(position.start_date)
  const left = Math.max(0, position.term_months - held)
  return {
    kind: 'revenue_share',
    title: `${position.deployment_name} · ${position.stake_pct}% stake`,
    held,
    lockMonths: RESALE.revenueShareLockMonths,
    sellerFeePct: revenueShareSellerFeePct(held),
    referencePrice: koboToNaira(revenueShareReferencePrice(position.last_3_months_avg_payout, left)),
    currency: position.currency,
    remaining: `${left} of ${position.term_months} months left`,
  }
}

// Shown on the Revenue, Network and Transactions tabs to someone who hasn't funded
// a deployment yet.
function NoPositions({ what }: { what: string }) {
  const { setActiveTab } = useDashboardStore()
  return (
    <Card>
      <div className="p-6 flex flex-col items-center text-center gap-3">
        <p className="text-sm font-semibold text-text-primary">Nothing here yet</p>
        <p className="text-xs text-text-tertiary max-w-sm leading-relaxed">
          Once you fund a deployment and your payment is verified, {what} will show here.
        </p>
        <button type="button" onClick={() => setActiveTab('deployments')} className="btn-brand text-sm px-5">
          Browse deployments
        </button>
      </div>
    </Card>
  )
}

// Investment summary: hidden on the Revenue tab. It is portfolio-wide backend data
// (GET /financing/dashboard/me/), not per hostel or per funding type, so it doesn't fit a
// tab that now shows only revenue share and fixed return sections. To restore, uncomment
// this, the useInvestorDashboard lines in RevenueTab, the card below, and re-add the
// formatMoney, useInvestorDashboard and InvestorPortfolio imports.
// // Real figures from GET /financing/dashboard/me/ where they exist; '—' while loading or unavailable.
// // Covers both revenue share and fixed-return investments.
// function investmentMetrics(portfolio?: InvestorPortfolio) {
//   const money = (amount: number) => (portfolio ? formatMoney(amount, portfolio.currency) : '—')
//   const p = portfolio
//   return [
//     { label: 'Initial investment amount', value: money(Number(p?.confirmed_investment_amount)) },
//     { label: 'Confirmed investments', value: p ? String(p.confirmed_investment_count) : '—' },
//     // Moved to the revenue share card: these are revenue share figures, not portfolio-wide.
//     // { label: 'Net income', value: PLACEHOLDER_METRICS.netIncome },
//     { label: 'Earnings to date', value: money(Number(p?.distribution_paid) + Number(p?.distribution_available)) },
//     // { label: 'Net % yield', value: PLACEHOLDER_METRICS.netYield },
//     // { label: 'Projected annualized yield', value: PLACEHOLDER_METRICS.projectedYield },
//     // { label: '3-year projected return', value: PLACEHOLDER_METRICS.projectedReturn3y },
//     // Backend values the dashboard didn't show before.
//     // Hidden for now: total of commitments not yet confirmed by payment.
//     // { label: 'Pending payment verification', value: money(Number(p?.pending_commitment_amount)) },
//     { label: 'Paid out to you', value: money(Number(p?.distribution_paid)) },
//     // Hidden for now: waiting for the backend to explain what ledger_balance means.
//     // { label: 'Ledger balance', value: money(Number(p?.ledger_balance)) },
//   ]
// }

// Revenue share earned over the last N months (this month included), in kobo.
function earnedOver(positions: RevenueSharePosition[], months: number, now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
  const fromKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`
  return positions
    .flatMap((p) => p.monthly_earnings)
    .filter((m) => m.month >= fromKey)
    .reduce((sum, m) => sum + m.amount, 0)
}

export function RevenueTab() {
  const { selectedView } = useDashboardStore()
  // Investment summary (hidden):
  // const { data: investorDashboard, isError: portfolioError } = useInvestorDashboard()
  // const metrics = investmentMetrics(investorDashboard?.portfolio)
  // const projectedTotal = 540000
  // const actualTotal = 510000
  // const variance = actualTotal - projectedTotal
  // const variancePct = Math.round((variance / projectedTotal) * 100)
  const { positions, deployments, hasPositions, isSuccess } = usePositions()
  const inView = <T extends { deployment_id: string }>(list: T[]) =>
    selectedView === 'all' ? list : list.filter((p) => p.deployment_id === selectedView)
  const rows = inView(positions.revenue_share)
  const fixedReturns = inView(positions.fixed_return)
  const colorOf = (id: string) => deployments.find((d) => d.id === id)?.color ?? '#555'
  // Revenue share figures, in kobo, for the hostels in view.
  const sum = (pick: (p: RevenueSharePosition) => number) => rows.reduce((total, p) => total + pick(p), 0)
  const revenueShareTotals = [
    { label: 'Invested', value: sum((p) => p.amount) },
    { label: 'Earned to date', value: sum((p) => p.earnings_to_date) },
    { label: 'This month so far', value: sum((p) => p.earnings_this_month) },
    { label: 'Monthly average', value: sum((p) => p.last_3_months_avg_payout) },
  ]
  // Whole months since the earliest position in view started earning. A period
  // longer than that has no full figure yet, so it shows N/A instead.
  const monthsEarning = rows.length ? Math.max(...rows.map((p) => monthsHeld(p.start_date))) : 0
  const earningsHistory = [3, 6, 12].map((months) => ({
    label: `${months} months`,
    value: months <= monthsEarning ? earnedOver(rows, months) : null,
  }))
  const [selling, setSelling] = useState<ResalePosition | null>(null)

  if (isSuccess && !hasPositions) return <NoPositions what="your earnings, payouts and investment terms" />

  return (
    <div className="grid gap-3 lg:grid-cols-2 items-start">
      {fixedReturns.length > 0 && <FixedReturnsCard investments={fixedReturns} onSell={setSelling} />}
      <ResaleModal position={selling} onClose={() => setSelling(null)} />

      {rows.length > 0 && <Card>
        <CardHeader>
          <div>
            <p className="card-title">Revenue share</p>
            <p className="card-subtitle">
              {selectedView === 'all' || rows.length !== 1
                ? `Earnings rise and fall with hostel revenue, for ${REVENUE_SHARE_TERM_MONTHS} months`
                : `Your ${rows[0].stake_pct}% stake in ${rows[0].deployment_name}'s ${rows[0].pool_pct}% financier pool`}
            </p>
          </div>
        </CardHeader>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4">
          {revenueShareTotals.map((total) => (
            <div key={total.label} className="stat-tile">
              <p className="stat-label">{total.label}</p>
              <p className="stat-value">{formatKobo(total.value, rows[0].currency)}</p>
            </div>
          ))}
        </div>

        <div className="px-4 pb-4">
          <p className="stat-label mb-2">Earned over the last</p>
          <div className="grid grid-cols-3 gap-2">
            {earningsHistory.map((item) => (
              <div key={item.label} className="stat-tile">
                <p className="stat-label">{item.label}</p>
                {item.value === null ? (
                  <p className="stat-value text-text-tertiary">N/A</p>
                ) : (
                  <p className="stat-value">{formatKobo(item.value, rows[0].currency)}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {rows.map((position) => {
          const held = monthsHeld(position.start_date)
          const term = position.term_months
          const month = Math.min(term, held + 1)
          return (
            <div key={position.id} className="px-4 py-3 border-t border-border">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Dot color={colorOf(position.deployment_id)} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{position.deployment_name}</p>
                    <p className="text-xs text-text-tertiary mt-0.5 truncate">{position.location}</p>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-medium text-text-primary">{formatKobo(position.earnings_to_date, position.currency)}</p>
                  <p className="text-xs text-text-tertiary mt-0.5">Stake {position.stake_pct}%</p>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                  <span>Month {month} of {term}</span>
                  <span>Next payout {formatDate(nextRevenueSharePayout(position.start_date).toISOString())}</span>
                </div>
                <div
                  className="h-1.5 rounded-full bg-surface-1 overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={term}
                  aria-valuenow={month}
                  aria-label={`Month ${month} of ${term}`}
                >
                  <div className="h-full bg-brand" style={{ width: `${(month / term) * 100}%` }} />
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3">
                <p className="text-xs text-text-tertiary">
                  {formatKobo(position.amount, position.currency)} invested · started {formatDate(position.start_date)}
                </p>
                <button
                  type="button"
                  onClick={() => setSelling(revenueShareResale(position))}
                  className="text-xs font-medium text-brand flex-shrink-0"
                >
                  Sell position
                </button>
              </div>
            </div>
          )
        })}

        <p className="px-4 py-3 text-xs text-text-tertiary leading-relaxed border-t border-border">
          Earnings accrue monthly and are paid to your bank account every {PAYOUT_EVERY_DAYS} days, within{' '}
          {PAYOUT_WITHIN_BUSINESS_DAYS} business days of each payout date. The {REVENUE_SHARE_TERM_MONTHS} months
          start when a site goes live, or when your payment is verified if it is already live.
        </p>

        {/* Yield and projection figures: hidden (see PLACEHOLDER_METRICS above).
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-4">
          {REVENUE_SHARE_METRICS.map((metric) => (
            <div key={metric.label} className="stat-tile">
              <p className="stat-label">{metric.label}</p>
              <p className="stat-value">{metric.value}</p>
            </div>
          ))}
        </div> */}
      </Card>}

      {/* Investment summary: hidden (see investmentMetrics above).
      <Card>
        <CardHeader>
          <p className="card-title">Investment summary</p>
        </CardHeader>
        {portfolioError && (
          <p role="alert" className="px-4 pt-3 text-xs text-text-tertiary">
            We could not load your portfolio right now.
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="stat-tile">
              <p className="stat-label">{metric.label}</p>
              <p className="stat-value">{metric.value}</p>
            </div>
          ))}
        </div>
      </Card> */}

      {/* Actual vs projected returns: commented out for now. To restore, uncomment this
          card and the projectedTotal / actualTotal / variance lines at the top of RevenueTab. */}
      {/* <Card>
        <CardHeader>
          <p className="card-title">Actual vs projected returns</p>
          <p className="text-xs text-text-tertiary">Variance {formatNaira(Math.abs(variance))} / {variancePct}%</p>
        </CardHeader>
        <div className="p-4 grid gap-3 md:grid-cols-3">
          <div className="stat-tile">
            <p className="stat-label">Projected return</p>
            <p className="mt-1 text-lg font-semibold text-text-primary">{formatNaira(projectedTotal)}</p>
          </div>
          <div className="stat-tile">
            <p className="stat-label">Actual return</p>
            <p className="mt-1 text-lg font-semibold text-text-primary">{formatNaira(actualTotal)}</p>
          </div>
          <div className="stat-tile">
            <p className="stat-label">Variance</p>
            <p className={`mt-1 text-lg font-semibold ${variance >= 0 ? 'text-brand' : 'text-warning'}`}>
              {variance >= 0 ? '+' : ''}{formatNaira(Math.abs(variance))}
            </p>
          </div>
        </div>
      </Card> */}


      {/* Subscription plan breakdown: hidden for now. Its placeholder figures don't
          match the payment structure (they add up to more than Bims's whole November
          gross) and can't be worked out from it. Restore once the backend sends
          per-plan revenue for each deployment.
      <div className="flex flex-col md:flex-row gap-3">
        <Card className="md:flex-1">
          <CardHeader><p className="card-title">Subscription plan breakdown</p></CardHeader>
          {[
            { plan: 'FroWeek', sessions: 39, avg: 2499, revenue: 97461, pct: 34.5 },
            { plan: 'FroMonth', sessions: 6, avg: 9559, revenue: 57354, pct: 20.3 },
            { plan: 'FroDay', sessions: 30, avg: 969, revenue: 29070, pct: 10.3 },
            { plan: 'DuoMonth', sessions: 1, avg: 14699, revenue: 14699, pct: 5.2 },
            { plan: 'DuoWeek', sessions: 3, avg: 3749, revenue: 11247, pct: 4.0 },
            { plan: 'TriWeek', sessions: 2, avg: 4949, revenue: 9898, pct: 3.5 },
          ].map((p) => (
            <div key={p.plan} className="row-item">
              <div>
                <p className="text-sm font-medium text-text-primary">{p.plan}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{p.sessions} sessions · average {formatNaira(p.avg)}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-text-primary">{formatNaira(p.revenue)}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{p.pct}%</p>
              </div>
            </div>
          ))}
        </Card>

        {/* <Card className="md:flex-1 h-fit">
          <CardHeader><p className="card-title">Capital movement summary</p></CardHeader>
          {[
            { name: 'Initial deployment', value: formatNaira(2500000), detail: 'Capital deployed to infrastructure' },
            { name: 'Investor uplift', value: formatNaira(326400), detail: 'Current net income generated' },
            { name: 'Revenue retention', value: '87%', detail: 'Available for reinvestment' },
          ].map((item) => (
            <div key={item.name} className="row-item">
              <div>
                <p className="text-sm text-text-primary">{item.name}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{item.detail}</p>
              </div>
              <p className="text-sm font-medium text-text-primary">{item.value}</p>
            </div>
          ))}
        </Card> *\/}
      </div> */}
    </div>
  )
}

// ─── Fixed returns ───────────────────────────────────────────────────────────

const PAYMENT_LABELS: Record<FixedReturnPayment['kind'], string> = {
  return: 'Return',
  principal: 'Principal',
  principal_and_return: 'Principal + return',
}

const PAYOUT_PLAN_LABELS: Record<FixedReturnInvestment['payout_plan'], string> = {
  early_return: 'Return paid early, principal at maturity',
  at_maturity: 'Paid in one payment at maturity',
}

// PROPOSED statuses from the payment structure.
const FIXED_STATUS: Record<FixedReturnStatus, { label: string; className: string }> = {
  pending_verification: { label: 'Pending verification', className: 'text-warning bg-warning/10 border-warning/30' },
  active: { label: 'Active', className: 'text-brand bg-brand/10 border-brand/30' },
  due: { label: 'Due', className: 'text-info bg-info/10 border-info/30' },
  paid: { label: 'Paid', className: 'text-text-secondary bg-surface-2 border-border' },
  overdue: { label: 'Overdue', className: 'text-danger bg-danger/10 border-danger/30' },
  defaulted: { label: 'Defaulted', className: 'text-danger bg-danger/10 border-danger/30' },
}

// Positions that can't be sold: not started, finished or in trouble.
const UNSELLABLE: FixedReturnStatus[] = ['pending_verification', 'paid', 'overdue', 'defaulted']

function fixedReturnResale(investment: FixedReturnInvestment): ResalePosition {
  const held = monthsHeld(investment.start_date)
  const left = Math.max(0, investment.term_months - held)
  return {
    kind: 'fixed_return',
    title: investment.deployment_name,
    held,
    lockMonths: RESALE.fixedReturnLockMonths,
    sellerFeePct: held < RESALE.fixedReturnLockMonths ? null : RESALE.fixedReturnSellerFeePct,
    referencePrice: koboToNaira(fixedReturnReferencePrice(investment)),
    currency: investment.currency,
    remaining: `${left} of ${investment.term_months} months left`,
  }
}

// Whole months since payment was verified, capped at the term.
function monthsElapsed(investment: FixedReturnInvestment) {
  const start = new Date(investment.start_date)
  const now = new Date()
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth())
  if (now.getDate() < start.getDate()) months -= 1
  return Math.min(investment.term_months, Math.max(0, months))
}

// The investor's fixed returns in the selected deployment(s); only shown when there are some.
function FixedReturnsCard({ investments, onSell }: {
  investments: FixedReturnInvestment[]
  onSell: (position: ResalePosition) => void
}) {
  // Sample data is all NGN; once real data arrives, totals across currencies would need splitting.
  const currency = investments[0]?.currency ?? 'NGN'
  // Amounts are kobo.
  const payments = investments.flatMap((investment) => investment.payments)
  const totals = [
    { label: 'Invested', value: investments.reduce((sum, i) => sum + i.principal, 0) },
    { label: 'Expected return', value: investments.reduce((sum, i) => sum + (i.principal * i.return_rate_pct) / 100, 0) },
    { label: 'Received', value: payments.filter((p) => p.paid_at).reduce((sum, p) => sum + p.amount, 0) },
    { label: 'Still to receive', value: payments.filter((p) => !p.paid_at).reduce((sum, p) => sum + p.amount, 0) },
  ]

  return (
    <Card>
      <CardHeader>
        <div>
          <p className="card-title">Fixed returns</p>
          <p className="card-subtitle">A set return on your investment, counted from payment verification</p>
        </div>
      </CardHeader>

      {investments.length === 0 ? (
        <p className="p-4 text-sm text-text-tertiary">
          Your fixed-return investments will show here soon.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4">
            {totals.map((total) => (
              <div key={total.label} className="stat-tile">
                <p className="stat-label">{total.label}</p>
                <p className="stat-value">{formatKobo(total.value, currency)}</p>
              </div>
            ))}
          </div>

          <div className="px-4 pb-4 space-y-2">
            {investments.map((investment) => {
              const elapsed = monthsElapsed(investment)
              const expectedReturn = (investment.principal * investment.return_rate_pct) / 100
              return (
                <div key={investment.id} className="inset-row p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-text-primary">{investment.deployment_name}</p>
                        <span className={`rounded-pill border px-2 py-0.5 text-xs font-medium ${FIXED_STATUS[investment.status].className}`}>
                          {FIXED_STATUS[investment.status].label}
                        </span>
                      </div>
                      <p className="text-xs text-text-tertiary mt-0.5">
                        {formatKobo(investment.principal, investment.currency)} · {investment.return_rate_pct}% over {investment.term_months} months
                      </p>
                      <p className="text-xs text-text-tertiary mt-0.5">{PAYOUT_PLAN_LABELS[investment.payout_plan]}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-semibold text-brand">
                        {formatKobo(investment.principal + expectedReturn, investment.currency)}
                      </p>
                      <p className="text-xs text-text-tertiary mt-0.5">Total you receive</p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                      <span>{elapsed} of {investment.term_months} months</span>
                      <span>Matures {formatDate(investment.maturity_date)}</span>
                    </div>
                    <div
                      className="h-1.5 rounded-full bg-surface-1 overflow-hidden"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={investment.term_months}
                      aria-valuenow={elapsed}
                      aria-label={`${elapsed} of ${investment.term_months} months`}
                    >
                      <div className="h-full bg-brand" style={{ width: `${(elapsed / investment.term_months) * 100}%` }} />
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    {investment.payments.map((payment) => (
                      <div key={`${payment.kind}-${payment.due_date}`} className="flex items-center justify-between text-xs">
                        <span className="text-text-secondary">
                          {PAYMENT_LABELS[payment.kind]} · {formatKobo(payment.amount, investment.currency)}
                        </span>
                        <span className={payment.paid_at ? 'text-brand' : 'text-text-tertiary'}>
                          {payment.paid_at ? `Paid ${formatDate(payment.paid_at)}` : `Due ${formatDate(payment.due_date)}`}
                        </span>
                      </div>
                    ))}
                  </div>

                  {investment.status === 'overdue' && (
                    <p className="mt-2 text-xs text-danger">
                      This payment is late. A daily late-payment penalty is added until it is paid.
                    </p>
                  )}

                  {!UNSELLABLE.includes(investment.status) && (
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onSell(fixedReturnResale(investment))}
                        className="text-xs font-medium text-brand"
                      >
                        Sell position
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </Card>
  )
}

// ─── Transactions Tab ─────────────────────────────────────────────────────────

// PLACEHOLDER transactions at the sample hostels. Replace with real data.
const MOCK_TXNS = [
  { id: '1', date: 'Dec 2', transactionId: 'TRX-1041', userId: 'UI-2041', amount: 2499, fees: 37.49, net: 2461.51, status: 'Success' as const, apLocation: 'Bims 3', hostel: 'Bims Hostel', deploymentId: 'bims' },
  { id: '2', date: 'Dec 4', transactionId: 'TRX-1042', userId: 'UI-2042', amount: 14699, fees: 320.49, net: 14378.51, status: 'Success' as const, apLocation: 'Bims 2', hostel: 'Bims Hostel', deploymentId: 'bims' },
  { id: '3', date: 'Dec 5', transactionId: 'TRX-1043', userId: 'UI-2043', amount: 2499, fees: 0, net: null, status: 'Abandoned' as const, apLocation: '—', hostel: 'Superb Hostel', deploymentId: 'superb' },
  { id: '4', date: 'Dec 9', transactionId: 'TRX-1044', userId: 'UI-2044', amount: 2499, fees: 0, net: null, status: 'Failed' as const, apLocation: '—', hostel: 'JayBee Hostel', deploymentId: 'jaybee' },
  { id: '5', date: 'Dec 14', transactionId: 'TRX-1045', userId: 'UI-2045', amount: 9559, fees: 243.39, net: 9315.61, status: 'Success' as const, apLocation: '2nd Floor 3', hostel: 'Bims Hostel', deploymentId: 'bims' },
  { id: '6', date: 'Dec 18', transactionId: 'TRX-1046', userId: 'UI-2046', amount: 9559, fees: 243.39, net: 9315.61, status: 'Success' as const, apLocation: '1st Floor 4', hostel: 'Superb Hostel', deploymentId: 'superb' },
  { id: '7', date: 'Dec 21', transactionId: 'TRX-1047', userId: 'UI-2047', amount: 2499, fees: 37.49, net: 2461.51, status: 'Success' as const, apLocation: 'Block A 1', hostel: 'JayBee Hostel', deploymentId: 'jaybee' },
  { id: '8', date: 'Dec 23', transactionId: 'TRX-1048', userId: 'UI-2048', amount: 9559, fees: 243.39, net: 9315.61, status: 'Success' as const, apLocation: 'Block B 2', hostel: 'Ola-Teems Hostel', deploymentId: 'olateems' },
  { id: '9', date: 'Dec 26', transactionId: 'TRX-1049', userId: 'UI-2049', amount: 2499, fees: 0, net: null, status: 'Failed' as const, apLocation: '—', hostel: 'Ola-Teems Hostel', deploymentId: 'olateems' },
]

export function TransactionsTab() {
  const { selectedView } = useDashboardStore()
  const { deploymentIds, hasPositions, isSuccess } = usePositions()
  const txns = MOCK_TXNS.filter((txn) =>
    selectedView === 'all' ? deploymentIds.includes(txn.deploymentId) : txn.deploymentId === selectedView
  )
  const total = networkFor(selectedView, deploymentIds).gateway.reduce((sum, count) => sum + count, 0)

  if (isSuccess && !hasPositions) return <NoPositions what="transactions from your deployments" />

  return (
    <Card>
      <CardHeader>
        <p className="card-title">Transactions</p>
        <p className="text-xs text-text-tertiary">{total} total</p>
      </CardHeader>

      {txns.length === 0 && (
        <p className="p-4 text-sm text-text-tertiary">No transactions at this deployment yet.</p>
      )}

      <div className="md:hidden">
        {txns.map((txn) => (
          <div key={txn.id} className="flex items-center gap-3 px-4 py-2.5 border-b border-border last:border-b-0">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-text-primary truncate">{txn.transactionId}</p>
              <p className="text-xs text-text-tertiary mt-0.5">{txn.date} · {txn.userId} · {txn.hostel ?? txn.apLocation}</p>
            </div>
            <div className="flex flex-col items-end gap-1 flex-shrink-0">
              <p className="text-sm font-medium text-text-primary">{formatNaira(txn.amount)}</p>
              <StatusBadge status={txn.status} />
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary">Date</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary">Transaction ID</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary">Hostel</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary">AP location</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Amount</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Fees</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Net</th>
              <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {txns.map((txn) => (
              <tr key={txn.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-2.5 text-text-secondary">{txn.date}</td>
                <td className="px-4 py-2.5 font-medium text-text-primary">{txn.transactionId}</td>
                <td className="px-4 py-2.5 text-text-secondary">{txn.hostel ?? '—'}</td>
                <td className="px-4 py-2.5 text-text-secondary">{txn.apLocation}</td>
                <td className="px-4 py-2.5 text-right font-medium text-text-primary">{formatNaira(txn.amount)}</td>
                <td className="px-4 py-2.5 text-right text-text-secondary">{txn.fees ? formatNairaFull(txn.fees) : '—'}</td>
                <td className="px-4 py-2.5 text-right text-text-secondary">{txn.net ? formatNairaFull(txn.net) : '—'}</td>
                <td className="px-4 py-2.5 text-right"><StatusBadge status={txn.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ViewAllFooter label="Load more transactions" onClick={() => {}} />
    </Card>
  )
}

// ─── Network Tab ─────────────────────────────────────────────────────────────

const GATEWAY_RESPONSES = [
  { label: 'Approved', description: 'Successful - payment captured', color: '#03c9a6' },
  { label: 'Not completed', description: 'Customer abandoned before completing', color: '#f5a623' },
  { label: 'Session timed out', description: 'Bank session timed out', color: '#ff5a5a' },
  { label: 'No transfer received', description: 'Bank transfer not received', color: '#ff5a5a' },
  { label: 'Marked successful', description: 'Marked successful but check status', color: '#555' },
  { label: 'Wrong amount', description: 'Wrong amount - check reconciliation', color: '#555' },
]

// PLACEHOLDER network figures per deployment (they add up to the old all-deployment
// totals). gateway counts follow GATEWAY_RESPONSES' order. Replace with real data.
type NetworkFigures = {
  downloadGB: number
  uploadGB: number
  users: number
  online: number
  accessPoints: number
  gateway: number[]
}

const NETWORK_BY_DEPLOYMENT: Record<string, NetworkFigures> = {
  bims: { downloadGB: 1112.9, uploadGB: 151.0, users: 30, online: 8, accessPoints: 12, gateway: [64, 6, 2, 1, 1, 0] },
  jaybee: { downloadGB: 268.4, uploadGB: 31.2, users: 14, online: 3, accessPoints: 4, gateway: [22, 3, 1, 0, 0, 0] },
  superb: { downloadGB: 1640.2, uploadGB: 210.7, users: 41, online: 11, accessPoints: 18, gateway: [97, 8, 3, 2, 1, 1] },
  olateems: { downloadGB: 512.8, uploadGB: 66.3, users: 18, online: 5, accessPoints: 7, gateway: [41, 4, 1, 1, 0, 0] },
  desola: { downloadGB: 38.5, uploadGB: 4.1, users: 3, online: 1, accessPoints: 3, gateway: [3, 1, 0, 0, 0, 0] },
}

const EMPTY_NETWORK: NetworkFigures = {
  downloadGB: 0, uploadGB: 0, users: 0, online: 0, accessPoints: 0, gateway: GATEWAY_RESPONSES.map(() => 0),
}

// One deployment's figures, or every deployment's added together.
// One deployment's figures, or the funded deployments' figures added together.
function networkFor(view: string, fundedIds: string[]): NetworkFigures {
  if (view !== 'all') return NETWORK_BY_DEPLOYMENT[view] ?? EMPTY_NETWORK
  return fundedIds.map((id) => NETWORK_BY_DEPLOYMENT[id] ?? EMPTY_NETWORK).reduce((sum, n) => ({
    downloadGB: sum.downloadGB + n.downloadGB,
    uploadGB: sum.uploadGB + n.uploadGB,
    users: sum.users + n.users,
    online: sum.online + n.online,
    accessPoints: sum.accessPoints + n.accessPoints,
    gateway: sum.gateway.map((count, i) => count + n.gateway[i]),
  }), EMPTY_NETWORK)
}

// Used by the hidden "Breakdown by location" card in NetworkTab.
// const AP_LOCATIONS = [
//   { name: 'Bims 4', downloadGB: 392.42, uploadGB: 36.33, totalGB: 428.75, activeClients: 4 },
//   { name: 'Bims 2', downloadGB: 257.62, uploadGB: 34.36, totalGB: 291.97, activeClients: 1 },
//   { name: 'Bims 1', downloadGB: 250.01, uploadGB: 28.16, totalGB: 278.17, activeClients: 2 },
//   { name: 'Bims 3', downloadGB: 182.87, uploadGB: 31.88, totalGB: 214.75, activeClients: 4 },
//   { name: '2nd Floor 1', downloadGB: 144.79, uploadGB: 20.34, totalGB: 165.13, activeClients: 1 },
// ]

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const COMMISSION_MONTHS = 6

// PLACEHOLDER: the backend does not return referral earnings yet. Replace with
// real figures once /referrals/me/ provides them.
const PLACEHOLDER_EARNINGS = 0

// Commission runs for the first 6 months after the referral. May change later if referrals structure changes.
function monthsLeft(referredAt: string) {
  const start = new Date(referredAt)
  const now = new Date()
  const elapsed = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth())
  return Math.max(0, COMMISSION_MONTHS - elapsed)
}

export function ReferralsTab() {
  const { user } = useAuthStore()
  const [copied, setCopied] = useState(false)

  // Keyed by user id so a different account signing in never sees cached referrals.
  const { data, isLoading, isError } = useQuery({
    queryKey: ['referrals', user?.id],
    queryFn: getMyReferrals,
    enabled: !!user,
  })

  // Opening this link pre-fills the code on the sign-up screen.
  const shareLink = data ? `${window.location.origin}/signup?ref=${encodeURIComponent(data.referral_code)}` : ''

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked (e.g. non-HTTPS); the link is still visible to copy by hand.
    }
  }

  if (isLoading) {
    return <Card><p className="p-4 text-sm text-text-tertiary">Loading referrals…</p></Card>
  }

  if (isError || !data) {
    return (
      <Card>
        <p role="alert" className="p-4 text-sm text-danger">
          We could not load your referrals. Please try again later.
        </p>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div>
            <p className="card-title">Referral earnings</p>
            <p className="card-subtitle">You earn 5% of the first 6 months of each financier you refer.</p>
          </div>
        </CardHeader>

        <div className="p-4 grid gap-2 md:grid-cols-3">
          <div className="stat-tile">
            <p className="stat-label">Your referral code</p>
            <p className="stat-value">{data.referral_code}</p>
          </div>
          <div className="stat-tile">
            <p className="stat-label">Total referrals</p>
            <p className="stat-value">{data.total_referrals}</p>
          </div>
          <div className="stat-tile">
            <p className="stat-label">Total earnings</p>
            <p className="stat-value">{formatNaira(PLACEHOLDER_EARNINGS)}</p>
          </div>
        </div>

        <div className="px-4 pb-4 flex items-center gap-2">
          <p className="flex-1 min-w-0 truncate inset-row px-3 py-2 text-xs text-text-secondary">
            {shareLink}
          </p>
          <button
            type="button"
            onClick={copyShareLink}
            className="btn-brand px-4 py-2 flex-shrink-0"
          >
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <p className="card-title">Your referrals</p>
          <p className="text-xs text-text-tertiary">Commission applies for the first 6 months</p>
        </CardHeader>
        <div className="grid gap-2 p-4 md:grid-cols-2 xl:grid-cols-3">
          {data.referrals.length === 0 && (
            <p className="text-sm text-text-tertiary">
              No referrals yet. Share your link to get started.
            </p>
          )}
          {data.referrals.map((referral) => (
            <div key={referral.email} className="inset-row px-3 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">{referral.email}</p>
                  <p className="text-xs text-text-tertiary mt-0.5">
                    Started {formatDate(referral.referred_at)} · {capitalize(referral.status)}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-semibold text-text-primary">{formatNaira(PLACEHOLDER_EARNINGS)}</p>
                  <p className="text-xs text-text-tertiary mt-0.5">{monthsLeft(referral.referred_at)} months left</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}

export function NetworkTab() {
  const { selectedView } = useDashboardStore()
  const { deploymentIds, hasPositions, isSuccess } = usePositions()
  const network = networkFor(selectedView, deploymentIds)
  const gatewayTotal = network.gateway.reduce((sum, count) => sum + count, 0)
  const pct = (count: number) => (gatewayTotal ? Math.round((count / gatewayTotal) * 1000) / 10 : 0)

  if (isSuccess && !hasPositions) return <NoPositions what="network usage at your deployments" />

  return (
    <>
      <div className="flex flex-col md:flex-row gap-3">
        <Card className="md:flex-1 h-fit">
          <CardHeader><p className="card-title">Network usage & access points</p></CardHeader>
          <div className="grid grid-cols-2">
            {[
              { label: 'Download', value: formatGB(network.downloadGB) },
              { label: 'Upload', value: formatGB(network.uploadGB) },
              { label: 'Total bandwidth', value: formatGB(network.downloadGB + network.uploadGB) },
              { label: 'Total users', value: String(network.users) },
              { label: 'Online now', value: String(network.online) },
              { label: 'Access points', value: String(network.accessPoints) },
            ].map((stat, i, arr) => (
              <div
                key={stat.label}
                className={[
                  'px-4 py-3',
                  i % 2 === 0 ? 'border-r border-border' : '',
                  i < arr.length - 2 ? 'border-b border-border' : '',
                ].join(' ')}
              >
                <p className="stat-label">{stat.label}</p>
                <p className="stat-value">{stat.value}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="md:flex-1">
          <CardHeader><p className="card-title">Gateway response breakdown</p></CardHeader>
          {GATEWAY_RESPONSES.map((g, i) => (
            <div key={g.label} className="row-item">
              <div className="flex items-center gap-2">
                <Dot color={g.color} />
                <div>
                  <p className="text-sm text-text-primary">{g.label}</p>
                  <p className="text-xs text-text-tertiary mt-0.5">{g.description}</p>
                </div>
              </div>
              <div className="text-right flex-shrink-0 ml-2">
                <p className="text-sm font-medium text-text-primary">{network.gateway[i]}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{pct(network.gateway[i])}%</p>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Breakdown by location: hidden for now. To restore, uncomment this card and
          the AP_LOCATIONS data near the top of the Network tab section. */}
      {/* <Card>
        <CardHeader>
          <p className="card-title">Breakdown by location</p>
          <button className="text-xs text-text-tertiary">View all →</button>
        </CardHeader>

        <div className="md:hidden">
          {AP_LOCATIONS.map((ap) => (
            <div key={ap.name} className="row-item">
              <div>
                <p className="text-sm text-text-primary">{ap.name}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{ap.activeClients} active client{ap.activeClients !== 1 ? 's' : ''}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-text-primary">{formatGB(ap.totalGB)}</p>
                <p className="text-xs text-text-tertiary mt-0.5">{ap.downloadGB.toFixed(1)} ↓ · {ap.uploadGB.toFixed(1)} ↑</p>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary">AP location</th>
                <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Download</th>
                <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Upload</th>
                <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Total</th>
                <th className="px-4 py-2.5 text-xs font-medium text-text-tertiary text-right">Active clients</th>
              </tr>
            </thead>
            <tbody>
              {AP_LOCATIONS.map((ap) => (
                <tr key={ap.name} className="border-b border-border last:border-b-0">
                  <td className="px-4 py-2.5 font-medium text-text-primary">{ap.name}</td>
                  <td className="px-4 py-2.5 text-right text-text-secondary">{formatGB(ap.downloadGB)}</td>
                  <td className="px-4 py-2.5 text-right text-text-secondary">{formatGB(ap.uploadGB)}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-text-primary">{formatGB(ap.totalGB)}</td>
                  <td className="px-4 py-2.5 text-right text-text-secondary">{ap.activeClients}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card> */}
    </>
  )
}