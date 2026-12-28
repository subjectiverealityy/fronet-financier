import type { InvestorPositions, Kobo, RevenueSharePosition } from '@/types'
import { nairaToKobo } from '@/lib/utils'

// SAMPLE DATA: made-up positions so the dashboard looks complete while the backend
// doesn't send real ones. Shown everywhere, including the live site, so everyone sees
// them as their own. Set to false to preview a brand-new investor who hasn't funded
// anything (the empty states), and before real investors use the app.
export const SHOW_SAMPLE_POSITIONS = true

// The sample investor holds:
//   Bims      revenue share 15% (₦105,000)
//   Superb    revenue share 20% (₦380,000)
//   JayBee    fixed return ₦100,000, paid at maturity
//   Ola-Teems fixed return ₦100,000, return paid early (₦30,000, already paid out)
// Both revenue shares went live on 24 September, so their first 90-day payout date
// (23 December) has passed and October and November's earnings are available for
// payout. September's six days earned too little to include.
// Each hostel has one funding type, matching its sample offer's `product`.
// These agree with the sample offers (sampleOffers.ts): every amount is a whole number
// of the offer's units, falls inside its funding window, and no hostel sells more
// than its capital required. In reality every hostel is still FroNet-owned
// (payment structure), so these positions are made up.
//
// Earnings follow the payment structure: each month, the investor earns the financier
// pool × their stake. October and November pools come from the structure: Bims's are
// exact (₦29,661 and ₦46,661, so a 15% stake earned ₦4,449 and ₦6,999); Superb's
// split its ₦56,100 monthly average by each month's gross. December is made up: the
// average pool for 27 days.

// Financier pool (₦) per month; the last month is the month so far.
const POOLS: Record<string, Record<string, number>> = {
  bims: { '2026-10': 29661, '2026-11': 46661, '2026-12': 33237 },
  superb: { '2026-10': 52700, '2026-11': 59500, '2026-12': 48861 },
}

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

// Fills in the earnings fields from the pool figures, the way the backend would.
function withEarnings(
  position: Omit<RevenueSharePosition, 'monthly_earnings' | 'earnings_to_date' | 'earnings_this_month' | 'last_3_months_avg_payout'>,
): RevenueSharePosition {
  const now = monthKey(new Date())
  const monthly_earnings = Object.entries(POOLS[position.deployment_id] ?? {})
    .filter(([month]) => month <= now)
    .map(([month, pool]): { month: string; amount: Kobo } => ({
      month,
      amount: nairaToKobo((pool * position.stake_pct) / 100),
    }))
  const complete = monthly_earnings.filter((m) => m.month < now).slice(-3)
  return {
    ...position,
    monthly_earnings,
    earnings_to_date: monthly_earnings.reduce((sum, m) => sum + m.amount, 0),
    earnings_this_month: monthly_earnings.find((m) => m.month === now)?.amount ?? 0,
    last_3_months_avg_payout: complete.length
      ? Math.round(complete.reduce((sum, m) => sum + m.amount, 0) / complete.length)
      : 0,
  }
}

export const SAMPLE_POSITIONS: InvestorPositions = {
  revenue_share: [
    withEarnings({
      // Paid in May; the term started at go-live on 24 September.
      id: 9201,
      deployment_id: 'bims',
      deployment_name: 'Bims Hostel',
      location: 'University of Ilorin',
      currency: 'NGN',
      amount: nairaToKobo(105000), // 21 units of ₦5,000: 15% of ₦700,000
      stake_pct: 15,
      pool_pct: 40,
      term_months: 36,
      start_date: '2026-09-24',
      paid_out: 0, // nothing requested yet
    }),
    withEarnings({
      // Paid in July; the term started at go-live on 24 September.
      id: 9202,
      deployment_id: 'superb',
      deployment_name: 'Superb Hostel',
      location: 'University of Lagos',
      currency: 'NGN',
      amount: nairaToKobo(380000), // 38 units of ₦10,000: 20% of ₦1,900,000
      stake_pct: 20,
      pool_pct: 40,
      term_months: 36,
      start_date: '2026-09-24',
      paid_out: 0, // nothing requested yet
    }),
  ],
  fixed_return: [
    {
      id: 9101,
      deployment_id: 'olateems',
      deployment_name: 'Ola-Teems Hostel',
      location: 'Obafemi Awolowo University',
      currency: 'NGN',
      principal: nairaToKobo(100000), // 10 units of ₦10,000
      return_rate_pct: 30,
      term_months: 12,
      payout_plan: 'early_return',
      status: 'active',
      start_date: '2026-08-14',
      maturity_date: '2027-08-14',
      payments: [
        { kind: 'return', amount: nairaToKobo(30000), due_date: '2026-11-14', paid_at: '2026-11-14' },
        { kind: 'principal', amount: nairaToKobo(100000), due_date: '2027-08-14', paid_at: null },
      ],
    },
    {
      id: 9102,
      deployment_id: 'jaybee',
      deployment_name: 'JayBee Hostel',
      location: 'University of Ilorin',
      currency: 'NGN',
      principal: nairaToKobo(100000), // 20 units of ₦5,000
      return_rate_pct: 30,
      term_months: 12,
      payout_plan: 'at_maturity',
      status: 'active',
      start_date: '2026-11-02',
      maturity_date: '2027-11-02',
      payments: [
        { kind: 'principal_and_return', amount: nairaToKobo(130000), due_date: '2027-11-02', paid_at: null },
      ],
    },
  ],
}
