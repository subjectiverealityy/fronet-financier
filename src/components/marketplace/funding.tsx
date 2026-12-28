// The funding flow inside an offer card: choosing units, committing, and
// showing where each commitment stands after that.
import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createCommitment } from '@/lib/api'
import { formatMoney } from '@/lib/utils'
import { createDevCommitment, setDevCommitmentStatus } from '@/lib/devCommitments'
import type { Commitment, CommitmentStatus, FixedReturnPayoutPlan, Offer } from '@/types'
import { PRODUCT_LABELS, offerProduct } from './product'

// ─── Terms ───────────────────────────────────────────────────────────────────

// Defaults from the payment structure (Dec 17, 2026). Offers don't send their own
// per-location terms yet, so these fill in until they do.
const DEFAULT_TERMS = {
  revenueSharePoolPct: 40,
  revenueShareTermMonths: 36,
  fixedReturnRatePct: 30,
  fixedReturnTenorMonths: 12,
  earlyReturnMonth: 3, // "return early" pays the return at month 3
}

function offerTerms(offer: Offer) {
  return {
    product: offerProduct(offer),
    poolPct: offer.revenue_share_pool_pct ?? DEFAULT_TERMS.revenueSharePoolPct,
    termMonths: offer.revenue_share_term_months ?? DEFAULT_TERMS.revenueShareTermMonths,
    ratePct: offer.fixed_return_rate_pct ?? DEFAULT_TERMS.fixedReturnRatePct,
    tenorMonths: offer.fixed_return_tenor_months ?? DEFAULT_TERMS.fixedReturnTenorMonths,
  }
}

const PLAN_LABELS: Record<FixedReturnPayoutPlan, string> = {
  at_maturity: 'paid at maturity',
  early_return: 'return paid early',
}

// e.g. "Fixed return, paid at maturity"; works without the offer's terms.
function productLabel(commitment: Commitment) {
  if (!commitment.product) return null
  const plan = commitment.product === 'fixed_return' && commitment.payout_plan ? `, ${PLAN_LABELS[commitment.payout_plan]}` : ''
  return PRODUCT_LABELS[commitment.product] + plan
}

// Stake = amount invested ÷ capital required (the offer's target amount).
function stakePct(amount: number, offer: Offer) {
  const capital = Number(offer.target_amount)
  if (!capital) return '—'
  return `${Number(((amount / capital) * 100).toFixed(2))}%`
}

// ─── Commitment form ─────────────────────────────────────────────────────────

// beforeCommit can hold the commit back (e.g. to ask for KYC first); it gets the commit to run later.
export function CommitmentForm({ offer, isSample, onCommitted, beforeCommit }: {
  offer: Offer
  isSample: boolean
  onCommitted: () => void
  beforeCommit?: (commit: () => void) => void
}) {
  const queryClient = useQueryClient()
  const unitsInputId = useId()
  const planName = useId()
  const terms = offerTerms(offer)

  const unitPrice = Number(offer.unit_price)
  // Smallest number of units that meets the offer's minimum investment.
  const minUnits = Math.max(1, unitPrice > 0 ? Math.ceil(Number(offer.minimum_investment) / unitPrice) : 1)
  const maxUnits = offer.available_units

  const [units, setUnits] = useState(minUnits)
  // Set by the deployment, not chosen by the investor.
  const product = terms.product
  const [plan, setPlan] = useState<FixedReturnPayoutPlan>('at_maturity')

  const mutation = useMutation({
    mutationFn: (payload: Parameters<typeof createCommitment>[1]) =>
      // BACKEND DOWN: sample offers save a stand-in commitment instead of sending a request.
      isSample ? createDevCommitment(offer, payload) : createCommitment(offer.slug, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['commitments'] })
      // Units left may have changed.
      if (!isSample) queryClient.invalidateQueries({ queryKey: ['offers'] })
      setUnits(minUnits)
      setPlan('at_maturity')
      onCommitted()
    },
  })

  if (maxUnits < minUnits) {
    return (
      <p className="p-4 text-sm text-text-tertiary">
        Not enough units are left to meet this offer's minimum investment.
      </p>
    )
  }

  // Keeps units a whole number between the minimum and units left (empty input → minimum).
  const clamp = (value: number) =>
    Math.min(maxUnits, Math.max(minUnits, Math.floor(value) || minUnits))
  const setClamped = (value: number) => setUnits(clamp(value))

  // Estimate only: the backend calculates the real amount.
  const estimate = clamp(units) * unitPrice
  const fixedReturn = (estimate * terms.ratePct) / 100
  const money = (amount: number) => formatMoney(amount, offer.currency)

  return (
    <div className="p-4 flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-text-primary">Fund this deployment</p>
        <p className="text-xs text-text-tertiary mt-0.5">
          {formatMoney(offer.unit_price, offer.currency)} per unit · minimum {minUnits} unit{minUnits !== 1 ? 's' : ''} · {maxUnits} left
        </p>
      </div>

      <div>
        <label htmlFor={unitsInputId} className="text-xs text-text-tertiary mb-1.5 block">Units</label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Fewer units"
            onClick={() => setClamped(units - 1)}
            disabled={units <= minUnits || mutation.isPending}
            className="btn-ghost w-11 h-11 text-base disabled:opacity-40"
          >
            −
          </button>
          <input
            id={unitsInputId}
            type="number"
            inputMode="numeric"
            min={minUnits}
            max={maxUnits}
            value={units}
            onChange={(e) => setUnits(Number(e.target.value))}
            onBlur={(e) => setClamped(Number(e.target.value))}
            disabled={mutation.isPending}
            className="flex-1 min-w-0 bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary text-center"
          />
          <button
            type="button"
            aria-label="More units"
            onClick={() => setClamped(units + 1)}
            disabled={units >= maxUnits || mutation.isPending}
            className="btn-ghost w-11 h-11 text-base disabled:opacity-40"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-card bg-surface-2 border border-border px-4 py-3">
        <p className="text-xs text-text-tertiary">Estimated amount</p>
        <p className="text-base font-semibold text-text-primary">{money(estimate)}</p>
      </div>

      <div className="rounded-card bg-surface-2 border border-border px-4 py-3">
        <p className="text-xs text-text-tertiary">
          Funding type: <span className="text-text-primary font-medium">{PRODUCT_LABELS[product]}</span>
        </p>
        <p className="text-xs text-brand mt-1">
          {product === 'revenue_share'
            ? `Your stake: ${stakePct(estimate, offer)} of this site's ${terms.poolPct}% financier pool`
            : `You receive ${money(estimate + fixedReturn)} in total`}
        </p>
      </div>

      {product === 'fixed_return' && (
        <fieldset className="flex flex-col gap-2 animate-fade-up" disabled={mutation.isPending}>
          <legend className="text-xs text-text-tertiary mb-1.5">When you are paid</legend>
          <ChoiceCard
            name={planName}
            checked={plan === 'at_maturity'}
            onChange={() => setPlan('at_maturity')}
            title="At maturity"
            description={`${money(estimate + fixedReturn)} in one payment at month ${terms.tenorMonths}.`}
          />
          <ChoiceCard
            name={planName}
            checked={plan === 'early_return'}
            onChange={() => setPlan('early_return')}
            title="Return early"
            description={`${money(fixedReturn)} at month ${DEFAULT_TERMS.earlyReturnMonth}, then ${money(estimate)} at month ${terms.tenorMonths}.`}
          />
        </fieldset>
      )}

      {mutation.isError && (
        <p role="alert" className="text-sm text-danger">{mutation.error.message}</p>
      )}

      <p className="text-xs text-warning bg-warning/10 border border-warning/30 rounded-card px-3 py-2">
        Once you commit, this decision cannot be reversed.
      </p>

      <button
        type="button"
        onClick={() => {
          // Send the corrected value directly; the state update lands after this click.
          const finalUnits = clamp(units)
          setUnits(finalUnits)
          const commit = () => mutation.mutate({
            units: finalUnits,
            product,
            ...(product === 'fixed_return' ? { payout_plan: plan } : {}),
          })
          if (beforeCommit) beforeCommit(commit)
          else commit()
        }}
        disabled={mutation.isPending}
        className="btn-brand w-full py-3 text-sm disabled:opacity-50"
      >
        {mutation.isPending ? 'Submitting…' : 'Commit to fund'}
      </button>
    </div>
  )
}

// A radio option styled as a selectable card.
function ChoiceCard({ name, checked, onChange, title, description, detail }: {
  name: string
  checked: boolean
  onChange: () => void
  title: string
  description: string
  detail?: string
}) {
  return (
    <label
      className={[
        'flex gap-3 rounded-card border px-3.5 py-3 cursor-pointer transition-colors',
        checked ? 'border-brand/60 bg-brand/5' : 'border-border bg-surface-2/60',
      ].join(' ')}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="radio mt-0.5" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-text-primary">{title}</span>
        <span className="block text-xs text-text-tertiary mt-0.5 leading-relaxed">{description}</span>
        {detail && <span className="block text-xs text-brand mt-1.5">{detail}</span>}
      </span>
    </label>
  )
}

// ─── Commitment status ───────────────────────────────────────────────────────

// Where the user's latest commitment on an offer stands. Always shown once they've
// committed, so it survives reloads (the funding form itself doesn't).
export function CommitmentStatusPanel({ commitment, fundingOpen, isSample }: { commitment: Commitment; fundingOpen: boolean; isSample: boolean }) {
  const product = productLabel(commitment)
  const stats = [
    { label: 'Units', value: String(commitment.units) },
    { label: 'Amount', value: formatMoney(commitment.amount, commitment.currency) },
    { label: 'Reference', value: `#${commitment.id}` },
  ]

  // Per the API guide: a commitment is pending until payment is verified, so never
  // present it as funded or active.
  const content = {
    pending: {
      tone: 'border-warning/30 bg-warning/5',
      badge: 'text-warning',
      title: 'Pending payment verification',
      text: "Your commitment is recorded. It will become an active investment once your payment is verified.",
    },
    confirmed: {
      tone: 'border-brand/30 bg-brand/5',
      badge: 'text-brand',
      title: 'Payment confirmed',
      text: `Your investment is active${commitment.confirmed_at ? ` as of ${formatDate(commitment.confirmed_at)}` : ''}.`,
    },
    failed: {
      tone: 'border-danger/30 bg-danger/5',
      badge: 'text-danger',
      title: 'Payment could not be verified',
      text: fundingOpen
        ? "This commitment was not completed so no investment was made. Funding is still open. You can try again."
        : "This commitment was not completed so no investment was made. Funding for this deployment has now ended.",
    },
  }[commitment.status] ?? {
    tone: 'border-border bg-surface-2/60',
    badge: 'text-text-tertiary',
    title: 'Commitment recorded',
    text: 'We will update this once your payment has been checked.',
  }

  return (
    <div className={`border-t p-4 flex flex-col gap-3 ${content.tone}`} role="status">
      <div>
        <p className={`text-sm font-semibold ${content.badge}`}>{content.title}</p>
        <p className="text-xs text-text-tertiary mt-1 leading-relaxed">{content.text}</p>
      </div>

      <div className="grid grid-cols-3 border border-border rounded-card overflow-hidden">
        {stats.map((s, i) => (
          <div key={s.label} className={['px-2.5 py-2 min-w-0', i < 2 ? 'border-r border-border' : ''].join(' ')}>
            <p className="stat-label mb-1">{s.label}</p>
            <p className="text-sm font-semibold text-text-primary truncate">{s.value}</p>
          </div>
        ))}
      </div>

      {product && <p className="text-xs text-text-secondary"><span className="text-text-tertiary">Funding type:</span> {product}</p>}

      {/* BACKEND DOWN: nothing can verify a sample commitment, so this lets you
          preview each state. Shown on the live site too; delete with the stand-ins. */}
      {isSample && <DevStatusPreview commitment={commitment} />}
    </div>
  )
}

const PREVIEW_STATES: { label: string; status: CommitmentStatus; fundingEnded?: boolean }[] = [
  { label: 'Pending', status: 'pending' },
  { label: 'Confirmed', status: 'confirmed' },
  { label: 'Failed', status: 'failed' },
  { label: 'Failed, funding ended', status: 'failed', fundingEnded: true },
]

function DevStatusPreview({ commitment }: { commitment: Commitment }) {
  const queryClient = useQueryClient()
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-dashed border-border pt-3">
      <p className="w-full text-xs text-text-tertiary mb-0.5">Hi user, click the following buttons to preview different funding states</p>
      {PREVIEW_STATES.map((state) => (
        <button
          key={state.label}
          type="button"
          onClick={() => {
            setDevCommitmentStatus(commitment.id, state.status, state.fundingEnded)
            queryClient.invalidateQueries({ queryKey: ['commitments'] })
            // A confirmed commitment becomes a position (and its deployment joins the picker).
            queryClient.invalidateQueries({ queryKey: ['positions'] })
          }}
          className="rounded-pill border border-border px-2.5 py-1 text-xs text-text-secondary"
        >
          {state.label}
        </button>
      ))}
    </div>
  )
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
