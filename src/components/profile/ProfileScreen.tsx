import { useEffect, useMemo, useState } from 'react'
import SubPageLayout from '@/components/layout/SubPageLayout'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
// AUTH REMOVED: log out and change password are hidden; restore these imports with them.
// import { signOut, getMyProfile, updateMyProfile } from '@/lib/api'
// import ChangePasswordModal from './ChangePasswordModal'
import { getMyProfile, updateMyProfile } from '@/lib/api'
import { KYC_STATUS_LABELS, NO_KYC } from '@/lib/kyc'
import type {
  ApiProfile,
  BankAccountProfile,
  BusinessKycProfile,
  KycProfile,
  PersonalKycProfile,
  User,
} from '@/types'

const emptyPersonalKyc: PersonalKycProfile = {
  fullName: '',
  nin: '',
  phone: '',
  address: '',
  dob: '',
}

const emptyBusinessKyc: BusinessKycProfile = {
  businessName: '',
  rcNumber: '',
  businessType: '',
  contactPerson: '',
  address: '',
}

const emptyBank: BankAccountProfile = {
  bankName: '',
  accountNumber: '',
  accountName: '',
}

// PLACEHOLDER: common Nigerian banks. Replace with the list the backend's payment
// provider supports (e.g. Paystack's bank list), which also gives each bank's code.
const BANKS = [
  'Access Bank', 'Citibank Nigeria', 'Ecobank Nigeria', 'Fidelity Bank', 'First Bank of Nigeria',
  'First City Monument Bank (FCMB)', 'Globus Bank', 'Guaranty Trust Bank (GTBank)', 'Jaiz Bank',
  'Keystone Bank', 'Kuda Microfinance Bank', 'Moniepoint Microfinance Bank', 'OPay', 'PalmPay',
  'Parallex Bank', 'Polaris Bank', 'Providus Bank', 'Stanbic IBTC Bank', 'Standard Chartered Bank',
  'Sterling Bank', 'SunTrust Bank', 'Titan Trust Bank', 'Union Bank of Nigeria',
  'United Bank for Africa (UBA)', 'Unity Bank', 'Wema Bank', 'Zenith Bank',
]

// Name, phone and date of birth come from the backend profile. NIN, address,
// business details and bank account have no backend field yet, so they stay local.
function buildProfile(user: User | null, apiProfile?: ApiProfile): KycProfile {
  const local = user?.kycProfile
  return {
    personal: {
      ...emptyPersonalKyc,
      ...(local?.personal ?? {}),
      fullName: apiProfile
        ? `${apiProfile.first_name} ${apiProfile.last_name}`.trim()
        : user?.name ?? '',
      phone: apiProfile?.phone_number ?? local?.personal.phone ?? '',
      dob: apiProfile?.date_of_birth ?? local?.personal.dob ?? '',
    },
    business: {
      ...emptyBusinessKyc,
      ...(local?.business ?? {}),
    },
    bank: {
      ...emptyBank,
      ...(local?.bank ?? {}),
    },
  }
}

// The backend stores first and last name separately: first word is the first
// name, the rest is the last name. Change if the provider handles it differently. Both backend and frontend should match in the final implementation.
function splitFullName(fullName: string) {
  const [first = '', ...rest] = fullName.trim().split(/\s+/)
  return { first_name: first, last_name: rest.join(' ') }
}

export default function ProfileScreen() {
  const queryClient = useQueryClient()
  const { user, updateUser } = useAuthStore()

  // Keyed by user id so a different account signing in never sees a cached profile.
  const profileKey = ['profile', user?.id]
  const { data: apiProfile, isLoading, isError } = useQuery({
    queryKey: profileKey,
    queryFn: getMyProfile,
    enabled: !!user,
  })

  const profile = useMemo(() => buildProfile(user, apiProfile), [user, apiProfile])

  const [personal, setPersonal] = useState<PersonalKycProfile>(profile.personal)
  const [business, setBusiness] = useState<BusinessKycProfile>(profile.business)
  const [bank, setBank] = useState<BankAccountProfile>(profile.bank ?? emptyBank)
  // Only shown after a save attempt, so the field is not flagged while being typed.
  const [showBankErrors, setShowBankErrors] = useState(false)
  const accountNumberError =
    bank.accountNumber && !/^\d{10}$/.test(bank.accountNumber) ? 'Account number must be 10 digits.' : ''
  const kyc = user?.kyc ?? NO_KYC

  // Refill the form when the backend profile arrives or after a save.
  useEffect(() => {
    setPersonal(profile.personal)
    setBusiness(profile.business)
    setBank(profile.bank ?? emptyBank)
  }, [profile])

  const saveMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (updated) => {
      queryClient.setQueryData(profileKey, updated)
      updateUser({
        name: `${updated.first_name} ${updated.last_name}`.trim(),
        firstName: updated.first_name,
        lastName: updated.last_name,
        kycProfile: { personal, business, bank },
        // PLACEHOLDER: the backend has no KYC status yet. Saving sends each check for
        // review (business only once something is filled in); verified ones stay verified.
        kyc: {
          personal: kyc.personal.status === 'verified' ? kyc.personal : { status: 'pending' },
          business: kyc.business.status === 'verified' || !Object.values(business).some((v) => v.trim())
            ? kyc.business
            : { status: 'pending' },
        },
      })
    },
  })

  const updatePersonal = (field: keyof PersonalKycProfile, value: string) => {
    setPersonal({ ...personal, [field]: value })
  }

  const updateBusiness = (field: keyof BusinessKycProfile, value: string) => {
    setBusiness({ ...business, [field]: value })
  }

  const updateBank = (field: keyof BankAccountProfile, value: string) => {
    setBank({ ...bank, [field]: value })
  }

  const handleSave = () => {
    if (!user || saveMutation.isPending) return
    setShowBankErrors(true)
    if (accountNumberError) return
    saveMutation.mutate({
      ...splitFullName(personal.fullName),
      phone_number: personal.phone.trim(),
      date_of_birth: personal.dob || null, // the backend rejects '' for a date
    })
  }

  // AUTH REMOVED: log out and change password.
  // // Clearing the session makes ProtectedRoute redirect to /login.
  // const [signingOut, setSigningOut] = useState(false)
  // const [changingPassword, setChangingPassword] = useState(false)
  // const handleSignOut = async () => {
  //   setSigningOut(true)
  //   await signOut()
  // }

  return (
    <SubPageLayout title="Profile" subtitle="Verification and account details">
        <div className="rounded-card border border-border bg-surface-1 p-4">
          <p className="card-title">Verification status</p>
          <p className="text-xs text-text-tertiary mt-1">
            You can fund a deployment once both are verified.
          </p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {([['Personal KYC', kyc.personal], ['Business KYC', kyc.business]] as const).map(([label, check]) => (
              <div key={label} className="inset-row px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-text-primary">{label}</span>
                  <span className={`text-xs ${check.status === 'verified' ? 'text-brand' : check.status === 'rejected' ? 'text-danger' : 'text-text-tertiary'}`}>
                    {KYC_STATUS_LABELS[check.status]}
                  </span>
                </div>
                {check.status === 'rejected' && check.rejectionReason && (
                  <p className="text-xs text-danger mt-1.5">Reason: {check.rejectionReason}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-card border border-border bg-surface-1 p-4">
          <p className="card-title mb-3">
            Personal verification
          </p>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-xs text-text-tertiary mb-1.5 block">Full name</label>
              <input
                value={personal.fullName}
                onChange={(e) => updatePersonal('fullName', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
            <div>
              <label className="text-xs text-text-tertiary mb-1.5 block">NIN</label>
              <input
                value={personal.nin}
                onChange={(e) => updatePersonal('nin', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
            <div>
              <label className="text-xs text-text-tertiary mb-1.5 block">Phone number</label>
              <input
                value={personal.phone}
                onChange={(e) => updatePersonal('phone', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
            <div>
              <label className="text-xs text-text-tertiary mb-1.5 block">Residential address</label>
              <input
                value={personal.address}
                onChange={(e) => updatePersonal('address', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
            <div>
              <label className="text-xs text-text-tertiary mb-1.5 block">Date of birth</label>
              <input
                type="date"
                value={personal.dob}
                onChange={(e) => updatePersonal('dob', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-border">
            <p className="card-title mb-3">
              Business verification
            </p>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="text-xs text-text-tertiary mb-1.5 block">
                  Business name
                </label>
                <input
                  value={business.businessName}
                  onChange={(e) => updateBusiness('businessName', e.target.value)}
                  className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
                />
              </div>

              <div>
                <label className="text-xs text-text-tertiary mb-1.5 block">
                  RC number
                </label>
                <input
                  value={business.rcNumber}
                  onChange={(e) => updateBusiness('rcNumber', e.target.value)}
                  className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
                />
              </div>

              <div>
                <label className="text-xs text-text-tertiary mb-1.5 block">
                  Nature of Business
                </label>
                <input
                  value={business.businessType}
                  onChange={(e) => updateBusiness('businessType', e.target.value)}
                  className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
                />
              </div>

              <div>
                <label className="text-xs text-text-tertiary mb-1.5 block">
                  Contact person
                </label>
                <input
                  value={business.contactPerson}
                  onChange={(e) => updateBusiness('contactPerson', e.target.value)}
                  className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
                />
              </div>

              <div>
                <label className="text-xs text-text-tertiary mb-1.5 block">
                  Business address
                </label>
                <input
                  value={business.address}
                  onChange={(e) => updateBusiness('address', e.target.value)}
                  className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-card border border-border bg-surface-1 p-4">
          <p className="card-title">Bank account</p>
          <p className="text-xs text-text-tertiary mt-1 mb-3">
            Your payouts are paid automatically into this account.
          </p>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="bank-name" className="text-xs text-text-tertiary mb-1.5 block">Bank</label>
              <select
                id="bank-name"
                value={bank.bankName}
                onChange={(e) => updateBank('bankName', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              >
                <option value="">Select your bank</option>
                {BANKS.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="account-number" className="text-xs text-text-tertiary mb-1.5 block">Account number</label>
              <input
                id="account-number"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                value={bank.accountNumber}
                onChange={(e) => updateBank('accountNumber', e.target.value.replace(/\D/g, ''))}
                aria-invalid={showBankErrors && !!accountNumberError}
                aria-describedby={showBankErrors && accountNumberError ? 'account-number-error' : undefined}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary aria-[invalid=true]:border-danger"
              />
              {showBankErrors && accountNumberError && (
                <p id="account-number-error" className="text-xs text-danger mt-1.5">{accountNumberError}</p>
              )}
            </div>
            <div className="md:col-span-2">
              <label htmlFor="account-name" className="text-xs text-text-tertiary mb-1.5 block">Account name</label>
              <input
                id="account-name"
                value={bank.accountName}
                onChange={(e) => updateBank('accountName', e.target.value)}
                className="w-full bg-surface-2 border border-border-strong rounded-card px-4 py-3 text-sm text-text-primary"
              />
            </div>
          </div>
        </div>

        {isError && (
          <p role="alert" className="text-sm text-danger">
            We could not load your saved profile. Changes you save will still be sent.
          </p>
        )}

        {saveMutation.isError && (
          <p role="alert" className="text-sm text-danger">
            {saveMutation.error.message}
          </p>
        )}

        {saveMutation.isSuccess && (
          <p className="text-sm text-text-tertiary">Changes saved.</p>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={isLoading || saveMutation.isPending}
          className="w-full md:w-auto md:self-end md:px-10 rounded-pill bg-brand text-black py-3 text-sm font-medium disabled:opacity-50"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save changes'}
        </button>

        {/* AUTH REMOVED: change password and log out.
        <div className="flex items-center justify-center gap-2 py-1 text-xs text-text-tertiary">
          <button type="button" onClick={() => setChangingPassword(true)}>
            Change password
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="disabled:opacity-50"
          >
            {signingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
        */}

      {/* AUTH REMOVED: <ChangePasswordModal open={changingPassword} onClose={() => setChangingPassword(false)} /> */}
    </SubPageLayout>
  )
}
