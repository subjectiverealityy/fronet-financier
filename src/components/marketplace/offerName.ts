import type { Offer } from '@/types'

// The name shown for an offer: its own title when it has one, otherwise the
// deployment's name (e.g. 'Bims Hostel').
export const offerName = (offer: Offer) => offer.title || offer.deployment_name || ''
