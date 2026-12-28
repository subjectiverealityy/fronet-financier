// Auth

export interface HealthCheckResponse {
  status: string
  service: string
  version: string
}

export interface PersonalKycProfile {
  fullName: string
  nin: string
  phone: string
  address: string
  dob: string
}

export interface BusinessKycProfile {
  businessName: string
  rcNumber: string
  businessType: string
  contactPerson: string
  address: string
}

// The account payouts are paid into. PROPOSED: the backend has no field for this
// yet. Suggested shape: bank_account { bank_code, account_number, account_name },
// with the account name looked up from the bank (e.g. Paystack's account resolve)
// rather than typed, so payouts cannot go to a mistyped account.
export interface BankAccountProfile {
  bankName: string
  accountNumber: string // NUBAN: 10 digits
  accountName: string
}

export interface KycProfile {
  personal: PersonalKycProfile
  business: BusinessKycProfile
  bank?: BankAccountProfile
}

export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected'

// One KYC check: personal or business.
export interface KycCheck {
  status: KycStatus
  rejectionReason?: string // set when status is 'rejected'
}

export interface User {
  id: string
  name: string
  firstName?: string
  lastName?: string
  email: string
  referralCode?: string
  // Personal and business KYC are reviewed separately. Funding a deployment
  // needs both verified (see canFund in lib/kyc.ts).
  kyc: { personal: KycCheck; business: KycCheck }
  role: 'partner' | 'prospect' // partner = has active deployments
  kycProfile?: KycProfile
}

// Backend Authentication 

export interface ApiUser {
  pk: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  is_staff: boolean
  date_joined: string
  // PROPOSED: the backend doesn't send KYC status yet. Personal and business are
  // reviewed separately; a user can fund only when both are 'verified', and the
  // commitment endpoint should refuse anyone else (not just the app).
  kyc?: { personal: ApiKycCheck; business: ApiKycCheck }
}

// PROPOSED: one KYC check as the backend would send it.
export interface ApiKycCheck {
  status: KycStatus
  rejection_reason: string | null
}

export interface RegistrationPayload {
  email: string
  password1: string
  password2: string
  first_name: string
  last_name: string
  referral_code?: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface AuthResponse {
  access: string
  refresh: string
  user?: ApiUser
}

// Profile

export interface ApiProfile {
  id: number
  user: number
  email: string
  first_name: string
  last_name: string
  phone_number: string | null
  date_of_birth: string | null // YYYY-MM-DD
  avatar_url: string | null
  created_at: string
  updated_at: string
}

// Only the writable fields; id, user, email and timestamps are read-only.
export type ProfileUpdatePayload = Partial<
  Pick<ApiProfile, 'first_name' | 'last_name' | 'phone_number' | 'date_of_birth' | 'avatar_url'>
>

// Passwords

export interface ChangePasswordPayload {
  old_password: string
  new_password1: string
  new_password2: string
}

export interface ResetPasswordConfirmPayload {
  uid: string // from the reset email link, sent back unchanged
  token: string
  new_password1: string
  new_password2: string
}

export interface DetailResponse {
  detail: string
}

// Referrals

export interface Referral {
  email: string
  date_joined: string
  status: string // e.g. 'completed'
  referred_at: string
}

export interface ReferralDetails {
  referral_code: string
  total_referrals: number
  referrals: Referral[]
}

export interface TokenRefreshResponse {
  access: string
  refresh?: string // present when the backend rotates the refresh token
}

// Locations

export interface Location {
  id: string
  name: string
  institution: string
  state: string
  status: 'live' | 'pending'
  myStakePct: number        
  myEarnings: number
}

// Dashboard 

export interface KPIs {
  grossRevenue: number
  netRevenue: number
  successfulTxns: number
  totalTxns: number
  failedTxns: number
  wifiUsers: number
  paystackFees: number
  financierEarnings: number
  financierSharePct: number
  myStakePct: number
  payoutBalance: number 
  payoutStatus: 'none' | 'pending'       
  lastPayoutAt?: string
}

export interface PlanBreakdown {
  plan: string
  sessions: number
  revenue: number
  averagePerSession: number
  pct: number
}

export interface ChannelSummary {
  channel: string
  txns: number
  revenue: number
  pct: number
}

export interface RevenueDistribution {
  landlordFee: number
  financierFee: number
  operatorFee: number
}

export interface GatewayResponse {
  label: string
  description: string
  count: number
  pct: number
  type: 'success' | 'warning' | 'error' | 'neutral'
}

export interface NetworkStats {
  downloadGB: number
  uploadGB: number
  totalBandwidthGB: number
  totalUsers: number
  onlineNow: number
  accessPoints: number
}

export interface APLocation {
  name: string
  downloadGB: number
  uploadGB: number
  totalGB: number
  activeClients: number
}

// Transactions 

export type TxnStatus = 'Success' | 'Abandoned' | 'Failed'
export type TxnChannel = 'BT' | 'bank' | 'card' | 'unknown'

export interface Transaction {
  id: string
  date: string
  customerName?: string
  transactionId?: string
  userId?: string
  amount: number
  fees: number
  net: number | null
  status: TxnStatus
  channel?: TxnChannel
  apLocation: string
  hostel?: string // present in aggregated view
}

// Marketplace 

export type DeploymentStage = 'paid' | 'procured' | 'invested' | 'live'

export interface Offer {
  id: number
  title: string
  slug: string // used for the offer detail and commitment endpoints
  summary: string
  location: string // the university's full name when the site serves one
  currency: string
  target_amount: string
  minimum_investment: string
  unit_price: string
  total_units: number
  units_sold: number
  available_units: number
  funding_amount: string
  target_return_note: string // free text, may be empty
  risk_note: string
  terms_url: string
  funding_opens_at: string | null
  funding_closes_at: string | null
  status: string // only 'published' offers are listed
  is_open: boolean
  // PROPOSED: the deployment (site) the offer belongs to. The dashboard's deployment
  // tabs are built from these and filter every tab by deployment_id.
  // Not sent by the backend yet.
  deployment_id?: string
  deployment_name?: string // e.g. 'Bims Hostel'
  gps_url?: string // PROPOSED: a map link to the site's exact location
  media?: OfferMedia[] // PROPOSED: photos and videos of the site, in display order
  // PROPOSED per-location terms (payment structure, Dec 17, 2026): the backend
  // doesn't send these yet, so the app falls back to the structure's defaults.
  // PROPOSED: how investors in this deployment earn. Set per deployment by the
  // backend; investors don't choose. One product per deployment.
  product?: InvestmentProduct
  revenue_share_pool_pct?: number
  revenue_share_term_months?: number
  fixed_return_rate_pct?: number
  fixed_return_tenor_months?: number
}

// PROPOSED: one photo or video of a deployment, shown in the offer card's gallery.
export interface OfferMedia {
  type: 'image' | 'video'
  url: string
  alt?: string // describes the photo for screen readers
  poster?: string // videos: the still shown before playing
}

// The two products in the Dec 17, 2026 payment structure.
export type InvestmentProduct = 'revenue_share' | 'fixed_return'

export interface CommitmentPayload {
  units: number // the backend works out the amount from unit_price; never send an amount
  payment_reference?: string
  // PROPOSED: the backend doesn't accept these yet. Confirm the field names with it.
  product: InvestmentProduct
  payout_plan?: FixedReturnPayoutPlan // fixed return only
}

// PROPOSED statuses: the backend has only confirmed 'pending'. 'confirmed' means
// payment was verified (the investment is active); 'failed' means it couldn't be.
export type CommitmentStatus = 'pending' | 'confirmed' | 'failed'

// A promise to invest. Not an investment until payment is verified.
export interface Commitment {
  id: number
  offer: Pick<Offer, 'id' | 'title' | 'slug'>
  currency: string
  unit_price: string
  units: number
  amount: string
  status: CommitmentStatus
  payment_reference: string
  confirmed_at: string | null
  // PROPOSED: needed to show which product was chosen and which commitment is newest.
  product?: InvestmentProduct
  payout_plan?: FixedReturnPayoutPlan | null
  created_at?: string
}

// Utility

export type DashboardView = 'all' | string // 'all' or a location id
export type DashboardTab = 'revenue' | 'transactions' | 'network' | 'deployments'

// Investor dashboard (GET /api/v1/financing/dashboard/me/)

export interface InvestorPortfolio {
  confirmed_investment_amount: number
  pending_commitment_amount: number // awaiting payment verification; not invested yet
  confirmed_investment_count: number
  distribution_available: number
  distribution_paid: number
  ledger_balance: number
  currency: string
}

export interface InvestorDashboard {
  portfolio: InvestorPortfolio
  // Item shapes aren't documented yet (the guide's example has empty lists).
  recent_investments: unknown[]
  recent_distributions: unknown[]
}

// Money in the PROPOSED shapes below is an integer number of kobo (₦1 = 100 kobo),
// as the payment structure stores it: ₦6,999.15 is 699915. The existing backend
// fields above (offers, commitments, portfolio) stay as naira strings.
export type Kobo = number

// Fixed-return investments. PROPOSED shape: the backend doesn't send these yet.
// Rate, term and payment dates come from the backend so a different offer
// (e.g. 25% or 18 months) needs no frontend change.

export type FixedReturnPayoutPlan =
  | 'early_return' // return paid early (at 3 months), principal at maturity
  | 'at_maturity' // principal + return in one payment at maturity

// PROPOSED (payment structure, Dec 17, 2026): a fixed-return investment's status.
export type FixedReturnStatus =
  | 'pending_verification'
  | 'active'
  | 'due'
  | 'paid'
  | 'overdue' // a stated daily late-payment penalty accrues
  | 'defaulted'

export interface FixedReturnPayment {
  kind: 'return' | 'principal' | 'principal_and_return'
  amount: Kobo
  due_date: string
  paid_at: string | null
}

export interface FixedReturnInvestment {
  id: number
  deployment_id: string // matches an offer's deployment_id
  deployment_name: string // e.g. 'Bims Hostel'
  location: string // e.g. 'University of Ilorin'
  currency: string
  principal: Kobo
  return_rate_pct: number // e.g. 30, copied from the location when payment was verified
  term_months: number // e.g. 12
  payout_plan: FixedReturnPayoutPlan
  status: FixedReturnStatus // PROPOSED
  start_date: string // when payment was verified
  maturity_date: string
  payments: FixedReturnPayment[]
}

// KYC settings (GET/PATCH /api/v1/financing/kyc/me/). Only these two fields are
// writable; NIN, BVN, passport and bank details must never be sent here.
export interface KycSettings {
  country_of_residence: string // assumed ISO code, e.g. "NG" (not specified in the guide)
  preferred_currency: string // e.g. "NGN"
}

// ─── Positions ───────────────────────────────────────────────────────────────
// PROPOSED (payment structure, Dec 17, 2026): what the investor actually holds,
// one entry per verified investment. The dashboard's deployment picker lists only
// deployments that appear here, and an empty list means they haven't funded
// anything yet. Proposed endpoint: GET /api/v1/financing/positions/me/

// A revenue share holding in one deployment.
export interface RevenueSharePosition {
  id: number
  deployment_id: string
  deployment_name: string
  location: string
  currency: string
  amount: Kobo // what they invested
  stake_pct: number // amount ÷ capital required, e.g. 15
  // The location's terms, copied onto the investment when payment was verified,
  // so later rate changes at the location don't affect it.
  pool_pct: number // the financier pool's share of distributable revenue, e.g. 40
  term_months: number // e.g. 36
  start_date: string // term start: go-live, or payment verification if already live
  // What their stake earned each month: financier pool × stake. The current
  // month is the amount so far. Oldest first; 'YYYY-MM'.
  monthly_earnings: { month: string; amount: Kobo }[]
  earnings_to_date: Kobo // sum of monthly_earnings
  earnings_this_month: Kobo // the current month's entry, or 0
  last_3_months_avg_payout: Kobo // average of the last 3 complete months, for the resale reference price
  paid_out: Kobo // PROPOSED: total already paid to the investor from this position
}

// PROPOSED: a request to pay the investor's available balance to their bank account.
// Endpoints to agree with the backend: POST /financing/payouts/ { amount } (kobo),
// GET /financing/payouts/me/, and a way to cancel a pending request.
export interface PayoutRequest {
  id: number
  amount: Kobo
  currency: string
  status: 'pending' | 'paid' | 'rejected'
  requested_at: string
  paid_at: string | null
}

export interface InvestorPositions {
  revenue_share: RevenueSharePosition[]
  fixed_return: FixedReturnInvestment[]
}
