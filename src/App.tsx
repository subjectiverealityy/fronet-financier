// AUTH REMOVED: everything auth-related in this file is commented out, so the app
// opens straight onto the dashboard as the guest user (see GUEST_USER in authStore).
// To bring auth back, uncomment it and put Outlet back in the router import.
import { Routes, Route, Navigate } from 'react-router-dom'
// import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
// import { useEffect } from 'react'
// import { useAuthStore } from '@/store/authStore'
import DashboardPage from '@/pages/DashboardPage'
import ReferralsPage from '@/pages/ReferralsPage'
// import SignupPage from '@/pages/SignupPage'
// import LoginPage from '@/pages/LoginPage'
// import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
// import ResetPasswordPage from '@/pages/ResetPasswordPage'
import KYCPage from '@/pages/KYCPage'
import ProfilePage from '@/pages/ProfilePage'
// Hidden while there's no backend to reach: restore with <HealthCheckStatusBanner /> below.
// import HealthCheckStatusBanner from '@/components/HealthCheckStatusBanner'
// import { restoreSession } from '@/lib/api'

// let restoring: Promise<void> | null = null
//
// function useRestoreSession() {
//   useEffect(() => {
//     restoring ??= restoreSession().then((user) =>
//       useAuthStore.getState().restoreUser(user)
//     )
//   }, [])
// }
//
// function ProtectedRoute() {
//   const { isAuthenticated, isRestoring } = useAuthStore()
//   if (isRestoring) return null
//   if (!isAuthenticated) return <Navigate to="/login" replace />
//   return <Outlet />
// }
//
// // Send already signed-in users to the dashboard.
// function GuestRoute() {
//   const { isAuthenticated, isRestoring } = useAuthStore()
//   if (isRestoring) return null
//   if (isAuthenticated) return <Navigate to="/" replace />
//   return <Outlet />
// }

export default function App() {
  // useRestoreSession()

  return (
    <>
      {/* <HealthCheckStatusBanner /> */}
      <Routes>
        {/* AUTH REMOVED: sign-in pages. /login and friends now fall through to the dashboard.
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        Open to everyone: the reset email link must work even if the user is signed in.
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        */}

        {/* AUTH REMOVED: these were wrapped in <Route element={<ProtectedRoute />}>. */}
        <Route path="/" element={<DashboardPage />} />
        <Route path="/referrals" element={<ReferralsPage />} />
        <Route path="/kyc" element={<KYCPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
