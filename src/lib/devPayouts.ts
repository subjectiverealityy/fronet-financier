import type { Kobo, PayoutRequest } from '@/types'

// BACKEND DOWN: stand-in storage for payout requests while the backend has no payout
// endpoint (see the PROPOSED PayoutRequest type). Requests are kept in this browser's
// localStorage, so they survive reloads. Delete this file, and its uses, once the
// backend accepts payout requests.

const KEY = 'fronet-dev-payouts'

export function readDevPayouts(): PayoutRequest[] {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? (JSON.parse(saved) as PayoutRequest[]) : []
  } catch {
    return []
  }
}

function writeDevPayouts(payouts: PayoutRequest[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(payouts))
  } catch {
    // storage blocked: requests will not survive a reload
  }
}

// Waits briefly so the "Requesting…" state shows, then saves a pending request.
export async function createDevPayout(amount: Kobo, currency: string): Promise<PayoutRequest> {
  await new Promise((resolve) => setTimeout(resolve, 800))
  const payout: PayoutRequest = {
    id: 1000 + Math.floor(Math.random() * 9000),
    amount,
    currency,
    status: 'pending',
    requested_at: new Date().toISOString(),
    paid_at: null,
  }
  writeDevPayouts([...readDevPayouts(), payout])
  return payout
}

export function cancelDevPayout(id: number) {
  writeDevPayouts(readDevPayouts().filter((p) => p.id !== id))
}
