import type { ApiKycCheck, KycCheck, KycStatus, User } from '@/types'

export const KYC_STATUS_LABELS: Record<KycStatus, string> = {
  none: 'Not submitted',
  pending: 'Pending review',
  verified: 'Verified',
  rejected: 'Rejected',
}

export const NO_KYC: User['kyc'] = { personal: { status: 'none' }, business: { status: 'none' } }

// Only users with both personal and business KYC verified can fund a deployment.
export const canFund = (user: User | null) =>
  user?.kyc.personal.status === 'verified' && user.kyc.business.status === 'verified'

export const toKycCheck = (check?: ApiKycCheck): KycCheck => ({
  status: check?.status ?? 'none',
  rejectionReason: check?.rejection_reason ?? undefined,
})
