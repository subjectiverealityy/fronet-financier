import type {
  KPIs,
  PlanBreakdown,
  ChannelSummary,
  GatewayResponse,
  NetworkStats,
  APLocation,
  Transaction,
  Offer,
  Commitment,
  CommitmentPayload,
  InvestorPositions,
  InvestorDashboard,
  KycSettings,
  Location,
  Kobo,
  PayoutRequest,
  HealthCheckResponse,
  RegistrationPayload,
  LoginPayload,
  AuthResponse,
  ApiUser,
  // BACKEND DOWN: only used by the token refresh below, which is commented out.
  // TokenRefreshResponse,
  User,
  ApiProfile,
  ProfileUpdatePayload,
  ReferralDetails,
  ChangePasswordPayload,
  ResetPasswordConfirmPayload,
  DetailResponse,
} from '@/types'
import { useApiStatusStore } from '@/store/apiStatusStore'
import { useAuthStore } from '@/store/authStore'
// BACKEND DOWN: stand-in commitment storage, used by getMyCommitments below.
import { readDevCommitments } from '@/lib/devCommitments'
// BACKEND DOWN: stand-in positions, used by getMyPositions below.
import { readDevPositions } from '@/lib/devPositions'
import { cancelDevPayout, createDevPayout, readDevPayouts } from '@/lib/devPayouts'
// BACKEND DOWN: saveTokens and clearTokens were only used by the token refresh below.
// import { getAccessToken, getRefreshToken, saveTokens, clearTokens } from '@/lib/session'
import { getAccessToken, getRefreshToken } from '@/lib/session'
import { toKycCheck } from './kyc'

const BASE_URL = import.meta.env.VITE_API_URL

if (!BASE_URL) {
  throw new Error('VITE_API_URL is not configured')
}

const HEALTH_CHECK_TIMEOUT_MS = 5000

// Errors

export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  status: number
  fields: FieldErrors

  constructor(status: number, message: string, fields: FieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

function toFieldErrors(body: unknown): FieldErrors {
  if (!body || typeof body !== 'object') return {}
  const fields: FieldErrors = {}
  for (const [key, value] of Object.entries(body)) {
    if (Array.isArray(value)) fields[key] = value.map(String)
    else if (typeof value === 'string') fields[key] = [value]
  }
  return fields
}

function toErrorMessage(status: number, body: unknown, fields: FieldErrors): string {
  const b = (body ?? {}) as { message?: unknown; detail?: unknown }
  if (typeof b.detail === 'string') return b.detail
  if (typeof b.message === 'string') return b.message
  const flat = Object.values(fields).flat()
  if (flat.length) return flat.join(' ')
  if (status === 403) return 'You do not have permission to do that.'
  if (status === 429 || status >= 500) return 'The server is busy. Please try again shortly.'
  return `API error ${status}`
}

// Token refresh

// BACKEND DOWN: token refresh (POST /api/v1/auth/token/refresh/) is commented out
// while the backend is down. Restore this block when it's back.
// // Shared promise so concurrent 401s trigger a single refresh call.
// let refreshing: Promise<boolean> | null = null
//
// async function requestTokenRefresh(): Promise<boolean> {
//   const refresh = getRefreshToken()
//   if (!refresh) return false
//   try {
//     const res = await fetch(`${BASE_URL}/api/v1/auth/token/refresh/`, {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify({ refresh }),
//     })
//     if (!res.ok) {
//       // Only clear if another tab hasn't already rotated in a newer token.
//       if (getRefreshToken() === refresh) clearTokens()
//       return false
//     }
//     saveTokens((await res.json()) as TokenRefreshResponse)
//     return true
//   } catch {
//     return false
//   }
// }
//
// function refreshAccessToken(): Promise<boolean> {
//   if (!refreshing) {
//     refreshing = requestTokenRefresh().finally(() => {
//       refreshing = null
//     })
//   }
//   return refreshing
// }

// Clearing auth state makes ProtectedRoute redirect to sign in.
const endSession = () => useAuthStore.getState().logout()

// Core request

async function apiFetch<T>(path: string, options?: RequestInit, isRetry = false): Promise<T> {
  const token = getAccessToken()
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    })
  } catch (err) {
    // A cancelled request is not a connection problem. Pass it through unchanged.
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    // fetch rejects when no HTTP response was received (offline, DNS, CORS, server down)
    useApiStatusStore.getState().reportNetworkFailure()
    throw new Error('Cannot reach the server. Check your connection.')
  }
  useApiStatusStore.getState().clearNetworkFailure()

  // BACKEND DOWN: refresh-and-retry on 401 is commented out, so a 401 just shows
  // as an error instead of signing you out. Restore when the backend is back.
  // // One refresh attempt per request, only when there is a session to refresh.
  // if (res.status === 401 && getRefreshToken() && !isRetry) {
  //   if (await refreshAccessToken()) return apiFetch<T>(path, options, true)
  //   // Token gone means the server rejected it; still present means a network blip.
  //   if (!getRefreshToken()) endSession()
  // }
  void isRetry // BACKEND DOWN: only used by the block above; delete this line when restoring it.

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const fields = res.status === 400 ? toFieldErrors(body) : {}
    throw new ApiError(res.status, toErrorMessage(res.status, body, fields), fields)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

// Auth

// BACKEND DOWN: stand-in sign-in while the backend is down, so the design can be
// worked on. Any email and password (even empty) signs in as a placeholder user,
// and no auth request is sent. Search the project for "BACKEND DOWN" to find every
// change, then restore the commented-out originals and delete these stand-ins.
const DEV_USER_KEY = 'fronet-dev-user'

function devUser(): ApiUser {
  try {
    const saved = localStorage.getItem(DEV_USER_KEY)
    if (saved) return JSON.parse(saved) as ApiUser
  } catch {
    // fall through to the default placeholder
  }
  return { pk: 1, email: 'designer@example.com', first_name: 'Design', last_name: 'Preview', full_name: '', is_staff: false, date_joined: new Date().toISOString() }
}

async function devSignIn(email: string, firstName = '', lastName = ''): Promise<AuthResponse> {
  const fallback = devUser()
  const user: ApiUser = {
    ...fallback,
    email: email || fallback.email,
    first_name: firstName || fallback.first_name,
    last_name: lastName || fallback.last_name,
  }
  try {
    localStorage.setItem(DEV_USER_KEY, JSON.stringify(user))
  } catch {
    // the placeholder user just won't survive a reload
  }
  // The refresh token is saved by the screens, which keeps you signed in on reload.
  return { access: 'dev-access', refresh: 'dev-refresh', user }
}

// BACKEND DOWN: original call, restore when the backend is back.
// export const register = (payload: RegistrationPayload) =>
//   apiFetch<AuthResponse>('/api/v1/auth/registration/', {
//     method: 'POST',
//     body: JSON.stringify(payload),
//   })
export const register = (payload: RegistrationPayload) =>
  devSignIn(payload.email, payload.first_name, payload.last_name)

// BACKEND DOWN: original call, restore when the backend is back.
// export const login = (payload: LoginPayload) =>
//   apiFetch<AuthResponse>('/api/v1/auth/login/', {
//     method: 'POST',
//     body: JSON.stringify(payload),
//   })
export const login = (payload: LoginPayload) => devSignIn(payload.email)

// Sends the refresh token so the backend can revoke it. Plain fetch: a logout
// should not trigger a token refresh and retry. Clearing local tokens is the real
// logout, so it happens even if the request fails.
export async function signOut() {
  // BACKEND DOWN: logout request commented out; signing out is just local for now.
  // const access = getAccessToken()
  // const refresh = getRefreshToken()
  // try {
  //   await fetch(`${BASE_URL}/api/v1/auth/logout/`, {
  //     method: 'POST',
  //     headers: {
  //       'Content-Type': 'application/json',
  //       ...(access ? { Authorization: `Bearer ${access}` } : {}),
  //     },
  //     body: JSON.stringify(refresh ? { refresh } : {}),
  //   })
  // } catch {
  //   // ignore: local logout below still signs the user out
  // } finally {
  //   endSession()
  // }
  endSession()
}

// BACKEND DOWN: original call, restore when the backend is back.
// export const getCurrentUser = () => apiFetch<ApiUser>('/api/v1/auth/user/')
export const getCurrentUser = async () => devUser()

// Map the backend user into the frontend User model.
export const toUser = (apiUser: ApiUser): User => ({
  id: String(apiUser.pk),
  name: apiUser.full_name || `${apiUser.first_name} ${apiUser.last_name}`.trim(),
  firstName: apiUser.first_name,
  lastName: apiUser.last_name,
  email: apiUser.email,
  kyc: { personal: toKycCheck(apiUser.kyc?.personal), business: toKycCheck(apiUser.kyc?.business) },
  role: 'prospect',
})

// On app load: trade the stored refresh token for an access token, then load the user.
export async function restoreSession(): Promise<User | null> {
  if (!getRefreshToken()) return null
  // BACKEND DOWN: original restore, put back when the backend is back.
  // if (!(await refreshAccessToken())) return null
  // try {
  //   return toUser(await getCurrentUser())
  // } catch {
  //   return null
  // }
  return toUser(devUser())
}

// Profile

// Created automatically by the backend on first access.
export const getMyProfile = () => apiFetch<ApiProfile>('/api/v1/profiles/me/')

export const updateMyProfile = (payload: ProfileUpdatePayload) =>
  apiFetch<ApiProfile>('/api/v1/profiles/me/', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

// Passwords

// BACKEND DOWN: the three password calls below are commented out and always
// succeed without contacting the backend. Restore the originals when it's back.

// export const changePassword = (payload: ChangePasswordPayload) =>
//   apiFetch<DetailResponse>('/api/v1/auth/password/change/', {
//     method: 'POST',
//     body: JSON.stringify(payload),
//   })
export const changePassword = async (payload: ChangePasswordPayload): Promise<DetailResponse> => {
  void payload
  return { detail: 'New password has been saved.' }
}

// export const requestPasswordReset = (email: string) =>
//   apiFetch<DetailResponse>('/api/v1/auth/password/reset/', {
//     method: 'POST',
//     body: JSON.stringify({ email }),
//   })
export const requestPasswordReset = async (email: string): Promise<DetailResponse> => {
  void email
  return { detail: 'Password reset e-mail has been sent.' }
}

// export const confirmPasswordReset = (payload: ResetPasswordConfirmPayload) =>
//   apiFetch<DetailResponse>('/api/v1/auth/password/reset/confirm/', {
//     method: 'POST',
//     body: JSON.stringify(payload),
//   })
export const confirmPasswordReset = async (payload: ResetPasswordConfirmPayload): Promise<DetailResponse> => {
  void payload
  return { detail: 'Password has been reset with the new password.' }
}

// Referrals

// BACKEND DOWN: referrals call commented out so the Referrals page design can be
// tested; it returns the stand-in data below instead. Restore the original when
// the backend is back.
// export const getMyReferrals = () => apiFetch<ReferralDetails>('/api/v1/referrals/me/')
export const getMyReferrals = async (): Promise<ReferralDetails> => ({
  referral_code: 'FRONET-DEMO',
  total_referrals: 3,
  referrals: [
    { email: 'ada.okafor@example.com', date_joined: '2026-12-02T09:15:00Z', status: 'completed', referred_at: '2026-12-02T09:15:00Z' },
    { email: 'tunde.bello@example.com', date_joined: '2026-10-18T14:40:00Z', status: 'completed', referred_at: '2026-10-18T14:40:00Z' },
    { email: 'chioma.eze@example.com', date_joined: '2026-06-05T11:05:00Z', status: 'pending', referred_at: '2026-06-05T11:05:00Z' },
  ],
})

// Health Check
export async function checkApiHealth(): Promise<HealthCheckResponse> {
  const res = await fetch(`${BASE_URL}/api/v1/auth/health/`, {
    signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`)
  return res.json()
}

// Locations

export const getMyLocations = () =>
  apiFetch<Location[]>('/financier/locations')

// Dashboard

interface DashboardParams {
  locationId?: string // omit for aggregated 'all'
  month: number
  year: number
}

export const getKPIs = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<KPIs>(`/financier/dashboard${loc}/kpis?month=${month}&year=${year}`)
}

export const getPlanBreakdown = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<PlanBreakdown[]>(`/financier/dashboard${loc}/plans?month=${month}&year=${year}`)
}

export const getChannelSummary = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<ChannelSummary[]>(`/financier/dashboard${loc}/channels?month=${month}&year=${year}`)
}

export const getGatewayResponses = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<GatewayResponse[]>(`/financier/dashboard${loc}/gateway?month=${month}&year=${year}`)
}

export const getNetworkStats = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<NetworkStats>(`/financier/dashboard${loc}/network?month=${month}&year=${year}`)
}

export const getAPBreakdown = ({ locationId, month, year }: DashboardParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<APLocation[]>(`/financier/dashboard${loc}/access-points?month=${month}&year=${year}`)
}

// Transactions

interface TxnParams extends DashboardParams {
  page?: number
  limit?: number
}

export const getTransactions = ({ locationId, month, year, page = 1, limit = 20 }: TxnParams) => {
  const loc = locationId ? `/${locationId}` : ''
  return apiFetch<{ data: Transaction[]; total: number; page: number }>(
    `/financier/dashboard${loc}/transactions?month=${month}&year=${year}&page=${page}&limit=${limit}`
  )
}

// Marketplace 

// KYC settings

export const getKycSettings = () => apiFetch<KycSettings>('/api/v1/financing/kyc/me/')

export const updateKycSettings = (payload: Partial<KycSettings>) =>
  apiFetch<KycSettings>('/api/v1/financing/kyc/me/', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

// Investor dashboard

export const getInvestorDashboard = () =>
  apiFetch<InvestorDashboard>('/api/v1/financing/dashboard/me/')

export const getOffers = () => apiFetch<Offer[]>('/api/v1/financing/offers/')

// 404 when the offer is missing, draft, closed or archived.
export const getOffer = (slug: string) =>
  apiFetch<Offer>(`/api/v1/financing/offers/${encodeURIComponent(slug)}/`)

// Creates a pending commitment, not a payment. Requires sign-in.
export const createCommitment = (slug: string, payload: CommitmentPayload) =>
  apiFetch<Commitment>(`/api/v1/financing/offers/${encodeURIComponent(slug)}/commitments/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

// The signed-in user's commitments, newest last, so the app can show where each
// one stands (pending, confirmed or failed) after a reload.
// PROPOSED endpoint: the backend doesn't list commitments yet. Confirm the path and
// shape with it, then use this:
// export const getMyCommitments = () => apiFetch<Commitment[]>('/api/v1/financing/commitments/me/')
// BACKEND DOWN: reads the stand-in commitments saved in this browser instead.
export const getMyCommitments = async (): Promise<Commitment[]> => readDevCommitments()

// PROPOSED endpoint: what the investor holds (verified investments), per deployment.
// Confirm the path and shape with the backend, then use this:
// export const getMyPositions = () => apiFetch<InvestorPositions>('/api/v1/financing/positions/me/')
// BACKEND DOWN: sample positions plus confirmed sample commitments instead.
export const getMyPositions = async (): Promise<InvestorPositions> => readDevPositions()

// Payouts. PROPOSED endpoints (see the PayoutRequest type); confirm the paths and
// shapes with the backend, then use these:
// export const getMyPayouts = () => apiFetch<PayoutRequest[]>('/api/v1/financing/payouts/me/')
// export const requestPayout = (amount: Kobo) =>
//   apiFetch<PayoutRequest>('/api/v1/financing/payouts/', { method: 'POST', body: JSON.stringify({ amount }) })
// export const cancelPayout = (id: number) =>
//   apiFetch<void>(`/api/v1/financing/payouts/${id}/cancel/`, { method: 'POST' })
// BACKEND DOWN: stand-ins kept in this browser instead.
export const getMyPayouts = async (): Promise<PayoutRequest[]> => readDevPayouts()
export const requestPayout = (amount: Kobo, currency: string) => createDevPayout(amount, currency)
export const cancelPayout = async (id: number) => cancelDevPayout(id)