import { useEffect, useRef, useState } from 'react'
import { formatKobo } from '@/lib/utils'
import type { Kobo, PayoutRequest } from '@/types'
import { PAYOUT_WITHIN_BUSINESS_DAYS } from './positions'

interface Props {
  open: boolean
  amount: Kobo // the full available balance
  currency: string
  onClose: () => void
  onConfirm: () => Promise<unknown>
}

// Confirms a payout request for the investor's full available balance.
export default function PayoutModal({ open, amount, currency, onClose, onConfirm }: Props) {
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const confirmRef = useRef<HTMLButtonElement>(null)

  function close() {
    if (submitting) return
    setDone(false)
    setError('')
    onClose()
  }

  // Focus the confirm button when the dialog opens.
  useEffect(() => {
    if (open) confirmRef.current?.focus()
  }, [open])

  if (!open) return null

  async function confirm() {
    setSubmitting(true)
    setError('')
    try {
      await onConfirm()
      setDone(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The payout could not be requested. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const money = formatKobo(amount, currency)

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payout-title"
        className="w-full max-w-md bg-surface-1 border-t md:border border-border-strong rounded-t-2xl md:rounded-2xl p-5 safe-bottom animate-fade-up"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && close()}
      >
        {done ? (
          <div className="flex flex-col items-center text-center gap-3 py-2">
            <div className="w-12 h-12 rounded-full bg-brand/10 border border-brand/20 flex items-center justify-center">
              <svg className="w-6 h-6 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <p id="payout-title" className="text-sm font-semibold text-text-primary">Payout requested</p>
              <p className="text-xs text-text-tertiary mt-1 max-w-xs leading-relaxed">
                {money} will be paid to your bank account within {PAYOUT_WITHIN_BUSINESS_DAYS} business days.
              </p>
            </div>
            <button type="button" onClick={close} className="btn-brand mt-2 w-full">Done</button>
          </div>
        ) : (
          <>
            <p id="payout-title" className="text-sm font-semibold text-text-primary">Request payout</p>
            <p className="text-xs text-text-tertiary mt-1 mb-4 leading-relaxed">
              Your full available balance will be paid to your bank account within {PAYOUT_WITHIN_BUSINESS_DAYS} business days.
            </p>
            <div className="bg-surface-2 border border-border rounded-card p-4 mb-4">
              <p className="text-xs text-text-tertiary mb-1">Amount</p>
              <p className="text-2xl font-semibold text-brand">{money}</p>
            </div>
            {error && <p role="alert" className="text-sm text-danger mb-3">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={close} disabled={submitting} className="btn-ghost flex-1 disabled:opacity-50">Cancel</button>
              <button
                ref={confirmRef}
                type="button"
                onClick={confirm}
                disabled={submitting}
                className="btn-brand flex-1 disabled:opacity-50"
              >
                {submitting ? 'Requesting…' : 'Confirm'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// Shows the investor's pending payout request and lets them cancel it.
export function PendingPayoutModal({ payout, onClose, onCancelRequest }: {
  payout: PayoutRequest | null
  onClose: () => void
  onCancelRequest: (id: number) => Promise<void>
}) {
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (payout) closeRef.current?.focus()
  }, [payout])

  if (!payout) return null

  function close() {
    if (cancelling) return
    setError('')
    onClose()
  }

  async function cancel(id: number) {
    setCancelling(true)
    setError('')
    try {
      await onCancelRequest(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The request could not be cancelled. Please try again.')
    } finally {
      setCancelling(false)
    }
  }

  const requestedOn = new Date(payout.requested_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pending-payout-title"
        className="w-full max-w-md bg-surface-1 border-t md:border border-border-strong rounded-t-2xl md:rounded-2xl p-5 safe-bottom animate-fade-up"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && close()}
      >
        <p id="pending-payout-title" className="text-sm font-semibold text-text-primary">Payout requested</p>
        <p className="text-xs text-text-tertiary mt-1 mb-4 leading-relaxed">
          Requested on {requestedOn}. It will be paid to your bank account within {PAYOUT_WITHIN_BUSINESS_DAYS} business days.
        </p>
        <div className="bg-surface-2 border border-border rounded-card p-4 mb-4">
          <p className="text-xs text-text-tertiary mb-1">Amount</p>
          <p className="text-2xl font-semibold text-brand">{formatKobo(payout.amount, payout.currency)}</p>
        </div>
        {error && <p role="alert" className="text-sm text-danger mb-3">{error}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => cancel(payout.id)}
            disabled={cancelling}
            className="btn-ghost flex-1 disabled:opacity-50"
          >
            {cancelling ? 'Cancelling…' : 'Cancel request'}
          </button>
          <button ref={closeRef} type="button" onClick={close} disabled={cancelling} className="btn-brand flex-1 disabled:opacity-50">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
