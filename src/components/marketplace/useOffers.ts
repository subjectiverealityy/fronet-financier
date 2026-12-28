import { useQuery } from '@tanstack/react-query'
import { getOffers } from '@/lib/api'
import { SAMPLE_OFFERS, SHOW_SAMPLE_OFFERS } from './sampleOffers'

// The offers list shown on the Deployments tab.
// Public list, the same for every user, so no user id in the key.
export function useOffers() {
  const query = useQuery({ queryKey: ['offers'], queryFn: getOffers })
  // Fall back to sample offers when the real list fails or is empty.
  // A failed query goes back to loading while it retries (each time a tab mounts), so
  // "has failed before" keeps the samples on screen instead of flickering away.
  const hasFailed = query.data === undefined && query.errorUpdateCount > 0
  const showSamples = SHOW_SAMPLE_OFFERS && (hasFailed || query.data?.length === 0)
  const offers = showSamples ? SAMPLE_OFFERS : query.data
  return { ...query, offers, showSamples }
}
