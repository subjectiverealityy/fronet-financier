import { useState } from 'react'
import { formatMoney } from '@/lib/utils'
import { RESALE } from './positions'

// Early exit (PROPOSED in the payment structure): a financier sells their position to
// another financier. FroNet has first refusal and no duty to buy back.
export interface ResalePosition {
  kind: 'revenue_share' | 'fixed_return'
  title: string // e.g. 'Bims Hostel · 15% stake'
  held: number // whole months held
  lockMonths: number
  sellerFeePct: number | null // null while locked in
  referencePrice: number
  currency: string
  remaining: string // e.g. '29 of 36 months left'
}

interface Props {
  position: ResalePosition | null
  onClose: () => void
}

export default function ResaleModal({ position, onClose }: Props) {
  const [price, setPrice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  if (!position) return null

  const money = (amount: number) => formatMoney(Math.round(amount), position.currency)
  const reference = Math.round(position.referencePrice)
  const asking = price === '' ? reference : Math.max(0, Number(price) || 0)
  const fee = position.sellerFeePct === null ? 0 : (asking * position.sellerFeePct) / 100
  const buyerFee = (asking * RESALE.buyerFeePct) / 100

  function close() {
    setPrice('')
    setDone(false)
    setSubmitting(false)
    onClose()
  }

  // BACKEND DOWN: there's no resale endpoint yet, so this only pretends to list it.
  // Proposed: POST /api/v1/financing/positions/<id>/listings/ { asking_price }
  async function submit() {
    setSubmitting(true)
    await new Promise((r) => setTimeout(r, 800))
    setSubmitting(false)
    setDone(true)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sell your position"
        className="w-full max-w-md bg-surface-1 border-t md:border border-border-strong rounded-t-2xl md:rounded-2xl p-5 safe-bottom animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold text-text-primary">Sell your position</p>
        <p className="text-xs text-text-tertiary mt-0.5">{position.title} · {position.remaining}</p>

        {done ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-card border border-brand/30 bg-brand/5 p-3.5">
              <p className="text-sm font-semibold text-brand">Listing requested</p>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Asking {money(asking)}. FroNet gets the first chance to buy it. If FroNet passes,
                other financiers can buy it. You will keep earning until the sale goes through.
              </p>
            </div>
            <button type="button" onClick={close} className="btn-brand text-sm w-full">Done</button>
          </div>
        ) : position.sellerFeePct === null ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-card border border-border bg-surface-2 p-3.5">
              <p className="text-sm text-text-primary">
                You can sell after {position.lockMonths} months.
              </p>
              <p className="text-xs text-text-tertiary mt-1">
                You have held this for {position.held} month{position.held === 1 ? '' : 's'}.
              </p>
            </div>
            <button type="button" onClick={close} className="btn-ghost text-sm w-full">Close</button>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-card border border-border bg-surface-2 p-3.5">
              <p className="stat-label">Reference price</p>
              <p className="mt-1 text-2xl font-semibold text-text-primary">{money(reference)}</p>
              <p className="text-xs text-text-tertiary mt-1 leading-relaxed">
                {position.kind === 'revenue_share'
                  ? `Your last 3 months' average payout over the months left, discounted at ${RESALE.monthlyDiscountPct}% a month.`
                  : `What you are still owed, discounted at ${RESALE.monthlyDiscountPct}% a month until each payment is due.`}
              </p>
            </div>

            <label className="block">
              <span className="text-xs text-text-tertiary mb-1.5 block">Your asking price</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={price}
                placeholder={String(reference)}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </label>

            <div className="rounded-card border border-border text-xs">
              <div className="flex justify-between px-3.5 py-2.5 border-b border-border">
                <span className="text-text-tertiary">Seller fee ({position.sellerFeePct}%)</span>
                <span className="text-text-secondary">−{money(fee)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-text-primary font-medium">You receive</span>
                <span className="text-text-primary font-semibold">{money(asking - fee)}</span>
              </div>
            </div>

            <ul className="text-xs text-text-tertiary leading-relaxed list-disc pl-4 space-y-0.5">
              <li>The buyer pays a {RESALE.buyerFeePct}% fee on top ({money(buyerFee)}).</li>
              <li>FroNet can buy it first, but does not have to.</li>
              <li>The buyer keeps your remaining term and original rates.</li>
              <li>{position.kind === 'revenue_share'
                ? 'Earnings before the sale date stay yours.'
                : 'Payments not yet made pass to the buyer.'}</li>
            </ul>

            <div className="flex gap-2">
              <button type="button" onClick={close} className="btn-ghost flex-1 text-sm">Cancel</button>
              <button
                type="button"
                onClick={submit}
                disabled={submitting || asking <= 0}
                className="btn-brand flex-1 text-sm disabled:opacity-50"
              >
                {submitting ? 'Listing…' : 'List for sale'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
