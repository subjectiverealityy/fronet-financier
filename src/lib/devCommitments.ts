import type { Commitment, CommitmentPayload, CommitmentStatus, Offer } from '@/types'
import { offerName } from '@/components/marketplace/offerName'

// BACKEND DOWN: stand-in storage for commitments while the backend is down, so the
// funding flow's states can be designed and tested. Commitments are kept in this
// browser's localStorage, so they survive reloads. Delete this file (and its uses,
// marked BACKEND DOWN) once the backend lists commitments.

const KEY = 'fronet-dev-commitments'

// A stored commitment, plus a preview-only flag that makes its offer look closed.
export interface DevCommitment extends Commitment {
  dev_funding_ended?: boolean
}

export function readDevCommitments(): DevCommitment[] {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? (JSON.parse(saved) as DevCommitment[]) : []
  } catch {
    return []
  }
}

function writeDevCommitments(commitments: DevCommitment[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(commitments))
  } catch {
    // storage blocked: commitments just won't survive a reload
  }
}

// Waits briefly so the "Submitting…" state shows, then saves a pending commitment.
export async function createDevCommitment(offer: Offer, payload: CommitmentPayload): Promise<Commitment> {
  await new Promise((resolve) => setTimeout(resolve, 800))
  const commitment: DevCommitment = {
    id: 1000 + Math.floor(Math.random() * 9000),
    offer: { id: offer.id, title: offerName(offer), slug: offer.slug },
    currency: offer.currency,
    unit_price: offer.unit_price,
    units: payload.units,
    amount: String(payload.units * Number(offer.unit_price)),
    status: 'pending',
    payment_reference: '',
    confirmed_at: null,
    product: payload.product,
    payout_plan: payload.payout_plan ?? null,
    created_at: new Date().toISOString(),
  }
  writeDevCommitments([...readDevCommitments(), commitment])
  return commitment
}

// Preview control: sets a stored commitment's status, as payment verification would.
export function setDevCommitmentStatus(id: number, status: CommitmentStatus, fundingEnded = false) {
  writeDevCommitments(
    readDevCommitments().map((c) =>
      c.id === id
        ? { ...c, status, confirmed_at: status === 'confirmed' ? new Date().toISOString() : null, dev_funding_ended: fundingEnded }
        : c
    )
  )
}
