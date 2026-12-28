import type { Commitment, FixedReturnInvestment, InvestorPositions, Offer, RevenueSharePosition } from '@/types'
import { readDevCommitments } from '@/lib/devCommitments'
import { nairaToKobo } from '@/lib/utils'
import { SAMPLE_OFFERS } from '@/components/marketplace/sampleOffers'
import { offerName } from '@/components/marketplace/offerName'
import { SAMPLE_POSITIONS, SHOW_SAMPLE_POSITIONS } from '@/components/dashboard/samplePositions'

// BACKEND DOWN: stand-in for the proposed positions endpoint. Returns the sample
// positions plus one for every sample commitment marked "Confirmed" in the preview,
// so funding a deployment adds it to the dashboard. Delete with the other stand-ins.

// Payment structure defaults, used when an offer doesn't send its own terms.
const FIXED_RATE_PCT = 30
const FIXED_TENOR_MONTHS = 12
const EARLY_RETURN_MONTH = 3
const REVENUE_SHARE_TERM_MONTHS = 36
const REVENUE_SHARE_POOL_PCT = 40

const addMonths = (iso: string, months: number) => {
  const date = new Date(iso)
  date.setMonth(date.getMonth() + months)
  return date.toISOString().slice(0, 10)
}

function deploymentOf(offer: Offer) {
  return {
    deployment_id: offer.deployment_id ?? offer.slug,
    deployment_name: offer.deployment_name || offerName(offer),
    location: offer.location,
  }
}

// Commitments and offers hold naira strings; positions hold kobo.
function toRevenueShare(c: Commitment, offer: Offer, start: string): RevenueSharePosition {
  const amount = Number(c.amount)
  const capital = Number(offer.target_amount)
  return {
    id: c.id,
    ...deploymentOf(offer),
    currency: c.currency,
    amount: nairaToKobo(amount),
    stake_pct: capital ? Number(((amount / capital) * 100).toFixed(2)) : 0,
    pool_pct: offer.revenue_share_pool_pct ?? REVENUE_SHARE_POOL_PCT,
    term_months: offer.revenue_share_term_months ?? REVENUE_SHARE_TERM_MONTHS,
    start_date: start.slice(0, 10),
    monthly_earnings: [], // nothing earned yet
    earnings_to_date: 0,
    earnings_this_month: 0,
    last_3_months_avg_payout: 0,
    paid_out: 0,
  }
}

function toFixedReturn(c: Commitment, offer: Offer, start: string): FixedReturnInvestment {
  const principal = nairaToKobo(Number(c.amount))
  const rate = offer.fixed_return_rate_pct ?? FIXED_RATE_PCT
  const tenor = offer.fixed_return_tenor_months ?? FIXED_TENOR_MONTHS
  const maturity = addMonths(start, tenor)
  const returnAmount = Math.round((principal * rate) / 100)
  const early = c.payout_plan === 'early_return'
  return {
    id: c.id,
    ...deploymentOf(offer),
    currency: c.currency,
    principal,
    return_rate_pct: rate,
    term_months: tenor,
    payout_plan: early ? 'early_return' : 'at_maturity',
    status: 'active',
    start_date: start.slice(0, 10),
    maturity_date: maturity,
    payments: early
      ? [
          { kind: 'return', amount: returnAmount, due_date: addMonths(start, EARLY_RETURN_MONTH), paid_at: null },
          { kind: 'principal', amount: principal, due_date: maturity, paid_at: null },
        ]
      : [{ kind: 'principal_and_return', amount: principal + returnAmount, due_date: maturity, paid_at: null }],
  }
}

export function readDevPositions(): InvestorPositions {
  const positions: InvestorPositions = SHOW_SAMPLE_POSITIONS
    ? { revenue_share: [...SAMPLE_POSITIONS.revenue_share], fixed_return: [...SAMPLE_POSITIONS.fixed_return] }
    : { revenue_share: [], fixed_return: [] }

  for (const c of readDevCommitments()) {
    if (c.status !== 'confirmed') continue
    const offer = SAMPLE_OFFERS.find((o) => o.slug === c.offer.slug)
    if (!offer) continue
    const start = c.confirmed_at ?? new Date().toISOString()
    if (c.product === 'fixed_return') positions.fixed_return.push(toFixedReturn(c, offer, start))
    else positions.revenue_share.push(toRevenueShare(c, offer, start))
  }
  return positions
}
