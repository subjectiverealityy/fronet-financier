// Rules from the payment structure (Dec 17, 2026) that the investor screens need.
// The backend owns the real figures; these only power the UI and its placeholders.
import type { FixedReturnInvestment, InvestorPositions, Kobo, RevenueSharePosition } from '@/types'

export const REVENUE_SHARE_TERM_MONTHS = 36
export const PAYOUT_EVERY_DAYS = 90
export const PAYOUT_WITHIN_BUSINESS_DAYS = 10

// Whole months from start to now (or to `end`), never negative.
export function monthsHeld(startIso: string, end = new Date()) {
  const start = new Date(startIso)
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth())
  if (end.getDate() < start.getDate()) months -= 1
  return Math.max(0, months)
}

// Revenue share pays every 90 days counted from the start date.
export function nextRevenueSharePayout(startIso: string, now = new Date()) {
  const start = new Date(startIso).getTime()
  const day = 24 * 60 * 60 * 1000
  const periods = Math.floor((now.getTime() - start) / (PAYOUT_EVERY_DAYS * day)) + 1
  return new Date(start + periods * PAYOUT_EVERY_DAYS * day)
}

// ─── Payouts ─────────────────────────────────────────────────────────────────
// Earnings become available for payout on their payout dates: every 90 days for
// revenue share, and each payment's due date for fixed returns. The investor then
// requests the available balance, which is paid within 10 business days.

const DAY = 24 * 60 * 60 * 1000
const isoDate = (date: Date) => date.toISOString().slice(0, 10)
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

// The latest revenue share payout date that has passed, or null before the first.
export function lastRevenueSharePayout(startIso: string, now = new Date()) {
  const start = new Date(startIso).getTime()
  const periods = Math.floor((now.getTime() - start) / (PAYOUT_EVERY_DAYS * DAY))
  return periods >= 1 ? new Date(start + periods * PAYOUT_EVERY_DAYS * DAY) : null
}

// A payout covers whole months only: what the stake earned in months before the payout date's month.
function earnedBefore(position: RevenueSharePosition, date: Date | null): Kobo {
  if (!date) return 0
  const key = monthKey(date)
  return position.monthly_earnings.filter((m) => m.month < key).reduce((sum, m) => sum + m.amount, 0)
}

export interface PayoutSummary {
  invested: Kobo
  paidOut: Kobo
  // Everything that has reached its payout date, paid out or not. Minus paidOut,
  // and minus any pending requests, this is what can be requested now.
  released: Kobo
  // The next payout date. Revenue share amounts are what has been earned towards it
  // so far (estimate: true); fixed-return amounts are exact.
  next: { date: string; amount: Kobo; estimate: boolean } | null
}

export function payoutSummary(positions: InvestorPositions, now = new Date()): PayoutSummary {
  const today = isoDate(now)
  const fixed = positions.fixed_return.filter((i) => i.status !== 'pending_verification')
  const payments = fixed.flatMap((i) => i.payments)
  const upcoming: { date: string; amount: Kobo; estimate: boolean }[] = []

  for (const p of positions.revenue_share) {
    if (monthsHeld(p.start_date, now) >= p.term_months) continue
    const next = nextRevenueSharePayout(p.start_date, now)
    const amount = earnedBefore(p, next) - earnedBefore(p, lastRevenueSharePayout(p.start_date, now))
    upcoming.push({ date: isoDate(next), amount, estimate: true })
  }
  for (const p of payments) {
    if (!p.paid_at && p.due_date > today) upcoming.push({ date: p.due_date, amount: p.amount, estimate: false })
  }
  const nextDate = upcoming.map((u) => u.date).sort()[0]
  const onNextDate = upcoming.filter((u) => u.date === nextDate)

  return {
    invested:
      positions.revenue_share.reduce((sum, p) => sum + p.amount, 0) + fixed.reduce((sum, i) => sum + i.principal, 0),
    paidOut:
      positions.revenue_share.reduce((sum, p) => sum + p.paid_out, 0) +
      payments.filter((p) => p.paid_at).reduce((sum, p) => sum + p.amount, 0),
    released:
      positions.revenue_share.reduce((sum, p) => sum + earnedBefore(p, lastRevenueSharePayout(p.start_date, now)), 0) +
      payments.filter((p) => p.paid_at || p.due_date <= today).reduce((sum, p) => sum + p.amount, 0),
    next: nextDate
      ? {
          date: nextDate,
          amount: onNextDate.reduce((sum, u) => sum + u.amount, 0),
          estimate: onNextDate.some((u) => u.estimate),
        }
      : null,
  }
}

// What a fixed return has earned the investor, in kobo: the return part of every
// payment that is now due to them (its due date has arrived), whether or not FroNet
// has paid it yet. Nothing counts while payment is still pending verification.
// Principal coming back is their own money, not earnings. Pass 'YYYY-MM' to count
// only payments that fell due in that month.
export function fixedReturnEarned(investment: FixedReturnInvestment, month?: string, now = new Date()): Kobo {
  if (investment.status === 'pending_verification') return 0
  const today = now.toISOString().slice(0, 10)
  return investment.payments
    .filter((p) => (p.paid_at || p.due_date <= today) && (!month || p.due_date.slice(0, 7) === month))
    .reduce((sum, p) => {
      if (p.kind === 'return') return sum + p.amount
      if (p.kind === 'principal_and_return') return sum + Math.max(0, p.amount - investment.principal)
      return sum // principal only
    }, 0)
}

// ─── Early exit and resale (PROPOSED) ────────────────────────────────────────

export const RESALE = {
  monthlyDiscountPct: 2.5, // 30% a year; configurable
  buyerFeePct: 2,
  // Revenue share: no sale in the first 6 months, then a falling seller fee.
  revenueShareLockMonths: 6,
  // Fixed return: shorter lock-in to suit the 12-month tenor.
  fixedReturnLockMonths: 3,
  fixedReturnSellerFeePct: 5,
}

// Seller fee for a revenue share position by whole months held; null while locked in.
export function revenueShareSellerFeePct(held: number) {
  if (held < RESALE.revenueShareLockMonths) return null // months 0–6
  if (held < 12) return 7.5 // months 7–12
  if (held < 24) return 5 // months 13–24
  return 3 // after 24 months
}

// Present value of a monthly payment over the months left, discounted monthly.
// ₦10,000 a month with 24 months left ≈ ₦178,850.
export function revenueShareReferencePrice(avgMonthlyPayout: number, monthsLeft: number) {
  const r = RESALE.monthlyDiscountPct / 100
  if (monthsLeft <= 0) return 0
  return avgMonthlyPayout * ((1 - (1 + r) ** -monthsLeft) / r)
}

// Unpaid fixed-return payments pass to the buyer, each discounted by the months until it's due.
export function fixedReturnReferencePrice(investment: FixedReturnInvestment, now = new Date()) {
  const r = RESALE.monthlyDiscountPct / 100
  return investment.payments
    .filter((p) => !p.paid_at)
    .reduce((sum, p) => {
      const monthsUntilDue = Math.max(0, monthsHeld(now.toISOString(), new Date(p.due_date)))
      return sum + p.amount / (1 + r) ** monthsUntilDue
    }, 0)
}
