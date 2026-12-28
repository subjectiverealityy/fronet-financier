import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import MediaGallery from './MediaGallery'
import { Card } from '@/components/ui'
import { getMyCommitments } from '@/lib/api'
import type { DevCommitment } from '@/lib/devCommitments'
import type { Commitment, Offer, User } from '@/types'
// DeploymentTracker is hidden for now; add it back to this import when restoring it.
import { OfferBody, FundingTotal } from './offerShared'
import { CommitmentForm, CommitmentStatusPanel } from './funding'
import { useOffers } from './useOffers'
import { offerName } from './offerName'
import { canFund, KYC_STATUS_LABELS, NO_KYC } from '@/lib/kyc'
import { usePositions } from '@/hooks/usePositions'

type OfferFilter = 'all' | 'fully-funded' | 'open'

const OFFER_FILTERS: { id: OfferFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'fully-funded', label: 'Fully funded' },
  { id: 'open', label: 'Open to funding' },
]

// Same rules as the offer card's buttons.
// Offers that aren't open yet (or have closed with units left) only show under All.
const OFFER_FILTER_TESTS: Record<OfferFilter, (offer: Offer) => boolean> = {
  all: () => true,
  'fully-funded': (offer) => offer.available_units === 0,
  open: (offer) => offer.is_open && offer.available_units > 0,
}

const EMPTY_FILTER_MESSAGES: Record<OfferFilter, string> = {
  all: 'No deployments are open right now. Check back soon.',
  'fully-funded': 'No deployments are fully funded yet.',
  open: 'No deployments are open to funding right now. Check back soon.',
}

const newestFirst = (a: Commitment, b: Commitment) =>
  (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id

// The offer list (formerly the Marketplace page), shown in the dashboard's
// Deployments tab. Renders as siblings, so the parent sets the spacing.
export function MarketplaceOffers() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const kycDone = canFund(user)
  // Set while the KYC prompt is open: the commit to run if the user skips (preview only).
  const [kycPrompt, setKycPrompt] = useState<{ commit: () => void; isSample: boolean } | null>(null)
  const [filter, setFilter] = useState<OfferFilter>('all')
  const filterName = useId()
  const [query, setQuery] = useState('')

  const { offers, showSamples, isLoading, isError } = useOffers()

  // Keyed by user id so a different account never sees cached commitments.
  const { data: commitments = [] } = useQuery({
    queryKey: ['commitments', user?.id],
    queryFn: getMyCommitments,
    enabled: !!user,
  })

  // Every deployment is listed; the search box narrows it by name, university or description.
  const search = query.trim().toLowerCase()
  const deploymentOffers = search
    ? offers?.filter((offer) =>
        [offerName(offer), offer.deployment_name, offer.location, offer.summary]
          .some((text) => text?.toLowerCase().includes(search)))
    : offers
  const filteredOffers = deploymentOffers?.filter(OFFER_FILTER_TESTS[filter])

  const sorted = [...commitments].sort(newestFirst)
  // The newest commitment per offer decides what its card shows.
  const latestByOffer = new Map<string, Commitment>()
  for (const c of sorted) if (!latestByOffer.has(c.offer.slug)) latestByOffer.set(c.offer.slug, c)

  return (
    <>
      {kycPrompt && (
        <KycRequiredModal
          kyc={user?.kyc ?? NO_KYC}
          onClose={() => setKycPrompt(null)}
          onComplete={() => navigate('/profile')}
          onSkip={kycPrompt.isSample ? () => {
            kycPrompt.commit()
            setKycPrompt(null)
          } : undefined}
        />
      )}

      {isLoading && !showSamples && <p className="text-sm text-text-tertiary">Loading deployments…</p>}

      {/* Hidden for now: the sample deployments show without a note.
      {showSamples && (
        <p className="text-xs text-warning bg-warning/10 border border-warning/30 rounded-card px-3 py-2">
          Preview: showing sample deployments because real ones could not be loaded.
        </p>
      )} */}

      {isError && !showSamples && (
        <p role="alert" className="text-sm text-danger">
          We could not load deployments. Please try again later.
        </p>
      )}

      <HowYouEarn />

      <div className="relative md:max-w-md">
        <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
        </svg>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
          placeholder="Search deployments"
          aria-label="Search deployments"
          className="w-full rounded-pill border border-border-strong bg-surface-2 py-2 pl-10 pr-10 text-sm text-text-primary placeholder:text-text-tertiary focus:border-brand focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-text-tertiary hover:text-text-primary"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {offers && offers.length > 0 && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="sr-only">Show deployments</legend>
          {OFFER_FILTERS.map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
              <input
                type="radio"
                name={filterName}
                value={option.id}
                checked={filter === option.id}
                onChange={() => setFilter(option.id)}
                className="radio"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      )}

      {filteredOffers && filteredOffers.length === 0 && (
        <p className="text-sm text-text-tertiary">
          {search
            ? deploymentOffers?.length === 0
              ? `No deployments match "${query.trim()}".`
              : `No deployments match "${query.trim()}" with this filter.`
            : EMPTY_FILTER_MESSAGES[filter]}
        </p>
      )}

      {/* Offer cards — 1 col mobile, 3 cols desktop */}
      {filteredOffers && filteredOffers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 items-start">
          {filteredOffers.map((offer) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              requireKyc={kycDone ? undefined : (commit) => setKycPrompt({ commit, isSample: !!showSamples })}
              isSample={!!showSamples}
              commitment={latestByOffer.get(offer.slug)}
            />
          ))}
        </div>
      )}
    </>
  )
}

// The two funding types, explained once at the top of the tab. Each deployment's card
// shows which one it uses. Text as written by the user.
const FUNDING_TYPES = [
  {
    title: 'Revenue share',
    description: "Earnings rise and fall with the hostel's revenue for 36 months and payouts are available every 90 days.",
  },
  {
    title: 'Fixed return',
    description: 'A set 30% return over 12 months.',
  },
]

// Collapsible. Open by default for someone who has not funded anything yet, closed
// for existing investors; tapping the header overrides either.
// Same max width as the search box below it on wider screens.
function HowYouEarn() {
  const { hasPositions, isSuccess } = usePositions()
  const [toggled, setToggled] = useState<boolean | null>(null)
  const open = toggled ?? (isSuccess && !hasPositions)
  const panelId = useId()

  return (
    <Card className="md:max-w-md">
      <button
        type="button"
        onClick={() => setToggled(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="text-sm font-semibold text-text-primary">How you earn</span>
        <svg
          className={`w-4 h-4 text-text-tertiary flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div id={panelId} hidden={!open} className={`px-4 pb-4 gap-3 ${open ? 'grid' : 'hidden'}`}>
        {FUNDING_TYPES.map((type) => (
          <div key={type.title}>
            <p className="text-sm font-medium text-text-primary">{type.title}</p>
            <p className="text-xs text-text-tertiary mt-0.5 leading-relaxed">{type.description}</p>
          </div>
        ))}
      </div>
    </Card>
  )
}

// Shown when someone without both personal and business KYC verified tries to commit.
function KycRequiredModal({ kyc, onComplete, onClose, onSkip }: {
  kyc: User['kyc']
  onComplete: () => void
  onClose: () => void
  onSkip?: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-required-title"
        className="w-full max-w-md bg-surface-1 border-t md:border border-border-strong rounded-t-2xl md:rounded-2xl p-5 safe-bottom animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0
                   01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332
                   9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <div className="flex-1">
            <p id="kyc-required-title" className="text-sm font-semibold text-text-primary">Complete your KYC to invest</p>
            <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
              Both your personal and business verification need to be approved before you can fund a deployment.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-card border border-border divide-y divide-border text-xs">
          {([['Personal verification', kyc.personal], ['Business verification', kyc.business]] as const).map(([label, check]) => (
            <div key={label} className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-text-secondary">{label}</span>
              <span className={check.status === 'verified' ? 'text-brand' : check.status === 'rejected' ? 'text-danger' : 'text-text-tertiary'}>
                {KYC_STATUS_LABELS[check.status]}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="btn-ghost flex-1 text-sm">Not now</button>
          <button type="button" onClick={onComplete} className="btn-brand flex-1 text-sm">Complete verification →</button>
        </div>

        {/* BACKEND DOWN: KYC can't be completed without the backend, so sample offers
            can skip it to preview the rest of the flow. Delete with the stand-ins. */}
        {onSkip && (
          <button type="button" onClick={onSkip} className="mt-3 w-full text-center text-xs text-text-tertiary underline">
            Continue without KYC (preview)
          </button>
        )}
      </div>
    </div>
  )
}

function OfferCard({ offer, isSample, commitment, requireKyc }: {
  offer: Offer
  isSample: boolean
  commitment?: Commitment
  requireKyc?: (commit: () => void) => void
}) {
  // BACKEND DOWN: the dev status preview can make an offer look closed.
  const previewEnded = !!(commitment as DevCommitment | undefined)?.dev_funding_ended
  const fullyFunded = offer.available_units === 0
  const fundingOpen = offer.is_open && !fullyFunded && !previewEnded
  // A pending commitment must be verified (or fail) before the user can commit again.
  const awaitingVerification = commitment?.status === 'pending'
  const canFund = fundingOpen && !awaitingVerification
  const [funding, setFunding] = useState(false)
  const panelId = useId()

  const toggleFunding = () => {
    setFunding((open) => !open)
  }

  return (
    <Card>
      {/* Photos and videos of the site; hidden when there are none. */}
      <MediaGallery media={offer.media} title={offerName(offer)} />

      <OfferBody offer={offer} />
      {/* Deployment progress (Paid → Procured → Invested → Live): hidden for now.
          To restore, uncomment this and add DeploymentTracker back to the import.
      <DeploymentTracker /> */}

      {/* Footer */}
      <div className="px-4 py-3 flex items-center justify-between">
        <FundingTotal offer={offer} />
        {awaitingVerification ? (
          <button disabled className="btn-ghost opacity-50 cursor-default">Pending</button>
        ) : fullyFunded || previewEnded ? (
          <button disabled className="btn-ghost opacity-50 cursor-default">Fully funded</button>
        ) : !fundingOpen ? (
          <button disabled className="btn-ghost opacity-50 cursor-default">Not open</button>
        ) : (
          <button
            onClick={toggleFunding}
            aria-expanded={funding}
            aria-controls={panelId}
            className={funding ? 'btn-ghost' : 'btn-brand'}
          >
            {funding ? 'Close' : 'Fund'}
          </button>
        )}
      </div>

      {/* Where the user's latest commitment stands. Always visible once they've committed. */}
      {commitment && <CommitmentStatusPanel commitment={commitment} fundingOpen={fundingOpen} isSample={isSample} />}

      {/* The funding form slides open below. It stays mounted so it can animate
          closed too, and is inert while closed so it can't be tabbed into. Anything
          typed here is lost on reload until the user commits. */}
      {canFund && (
        <div
          id={panelId}
          aria-hidden={!funding}
          {...(funding ? {} : { inert: '' })}
          className={[
            'grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
            funding ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          ].join(' ')}
        >
          <div className="overflow-hidden">
            <div className="border-t border-border">
              <CommitmentForm offer={offer} isSample={isSample} onCommitted={() => setFunding(false)} beforeCommit={requireKyc} />
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
