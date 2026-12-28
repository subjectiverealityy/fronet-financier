import type { InvestmentProduct, Offer } from '@/types'

export const PRODUCT_LABELS: Record<InvestmentProduct, string> = {
  revenue_share: 'Revenue share',
  fixed_return: 'Fixed return',
}

// Each deployment is either revenue share or fixed return, set by the backend.
// BACKEND DOWN: real offers don't send `product` yet, so they fall back to revenue share.
export const offerProduct = (offer: Offer): InvestmentProduct => offer.product ?? 'revenue_share'
