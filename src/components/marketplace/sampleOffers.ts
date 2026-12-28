import type { InvestmentProduct, Offer, OfferMedia } from '@/types'

// SAMPLE DATA: offers for previewing the Deployments tab while the backend's
// financing endpoints aren't deployed. Used everywhere, including the live site,
// whenever the real offers can't be loaded or the list is empty. Set to false
// before real investors use the app.
export const SHOW_SAMPLE_OFFERS = true

// The five existing hostels from the payment structure (Dec 17, 2026), offered as
// new positions. Capital required = each hostel's installation cost, as the
// structure assumes. PLACEHOLDERS: the universities (except Bims's), unit prices,
// units sold, funding dates and which offers are open are all made up.
//
// Titles are blank so cards show the deployment name; a title only shows when set.
// Minimums follow the proposed ₦100,000 default. Projected returns are left empty:
// two months of data is too little to promise a yield.

// PLACEHOLDER media, the same set for every sample deployment: the two photos the
// old Deployments tab used, repeated to fill the gallery. Replace with each site's
// own photos and videos once the backend sends them (the PROPOSED Offer.media field).
const PHOTO_A = 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1200&q=80'
const PHOTO_B = 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=80'
const SAMPLE_MEDIA: OfferMedia[] = [
  { type: 'image', url: PHOTO_A, alt: 'Deployment photo' },
  { type: 'image', url: PHOTO_B, alt: 'Deployment photo' },
  { type: 'image', url: PHOTO_A, alt: 'Deployment photo' },
]

const RISK = 'Returns depend on Wi-Fi subscriptions and are not guaranteed.'

// Builds an offer so the unit figures always add up: total units = capital ÷ unit
// price, and units left = total − sold.
function sampleOffer(o: {
  id: number
  deployment_id: string
  deployment_name: string
  location: string
  summary: string
  capital: number // ₦, the hostel's installation cost
  unit_price: number // ₦
  units_sold: number
  opens: string
  closes: string
  is_open: boolean
  product: InvestmentProduct
  risk_note?: string
  terms_url?: string
}): Offer {
  const total_units = o.capital / o.unit_price
  return {
    id: o.id,
    title: '',
    slug: `sample-${o.deployment_id}`,
    summary: o.summary,
    location: o.location,
    currency: 'NGN',
    target_amount: o.capital.toFixed(2),
    minimum_investment: '100000.00',
    unit_price: o.unit_price.toFixed(2),
    total_units,
    units_sold: o.units_sold,
    available_units: total_units - o.units_sold,
    funding_amount: o.capital.toFixed(2),
    target_return_note: '',
    risk_note: o.risk_note ?? '',
    terms_url: o.terms_url ?? '',
    funding_opens_at: `${o.opens}T00:00:00Z`,
    funding_closes_at: `${o.closes}T00:00:00Z`,
    status: 'published',
    is_open: o.is_open,
    deployment_id: o.deployment_id,
    deployment_name: o.deployment_name,
    media: SAMPLE_MEDIA,
    product: o.product,
  }
}

export const SAMPLE_OFFERS: Offer[] = [
  sampleOffer({
    id: 9001,
    deployment_id: 'bims',
    deployment_name: 'Bims Hostel',
    location: 'University of Ilorin',
    summary: 'Wi-Fi access points and backup power across Bims Hostel, near the University of Ilorin.',
    capital: 700000,
    unit_price: 5000, // 140 units
    units_sold: 61, // includes the sample investor's 21
    opens: '2026-05-01',
    closes: '2027-02-20',
    is_open: true,
    product: 'revenue_share',
    risk_note: RISK,
    terms_url: 'https://example.com/terms', // PLACEHOLDER link
  }),
  sampleOffer({
    id: 9002,
    deployment_id: 'jaybee',
    deployment_name: 'JayBee Hostel',
    location: 'University of Ilorin', // guessed
    summary: 'Wi-Fi for JayBee Hostel, near the University of Ilorin.',
    capital: 230000,
    unit_price: 5000, // 46 units
    units_sold: 20, // the sample investor's
    opens: '2026-10-15',
    closes: '2027-01-31',
    is_open: true,
    product: 'fixed_return',
    // No RISK note: it says returns depend on subscriptions, which isn't true of a fixed return.
  }),
  sampleOffer({
    id: 9003,
    deployment_id: 'superb',
    deployment_name: 'Superb Hostel',
    location: 'University of Lagos', // guessed
    summary: 'Wi-Fi access points and backup power across Superb Hostel, near the University of Lagos.',
    capital: 1900000,
    unit_price: 10000, // 190 units
    units_sold: 98, // includes the sample investor's 38
    opens: '2026-07-01',
    closes: '2027-03-31',
    is_open: true,
    product: 'revenue_share',
    risk_note: RISK,
  }),
  sampleOffer({
    id: 9004,
    deployment_id: 'olateems',
    deployment_name: 'Ola-Teems Hostel',
    location: 'Obafemi Awolowo University', // guessed
    summary: 'Wi-Fi for Ola-Teems Hostel, near Obafemi Awolowo University.',
    capital: 470000,
    unit_price: 10000, // 47 units
    units_sold: 47, // fully funded, including the sample investor's 10
    opens: '2026-08-01',
    closes: '2026-10-31',
    is_open: false,
    product: 'fixed_return',
  }),
  sampleOffer({
    id: 9005,
    deployment_id: 'desola',
    deployment_name: 'Desola Hostel',
    location: 'Covenant University', // guessed
    summary: 'Wi-Fi for Desola Hostel, near Covenant University.',
    capital: 600000,
    unit_price: 10000, // 60 units
    units_sold: 0,
    // Not open yet: at its October–November revenue it would take about 550 months
    // to recover its cost (payment structure).
    opens: '2027-03-01',
    closes: '2027-05-31',
    is_open: false,
    product: 'revenue_share',
  }),
]
