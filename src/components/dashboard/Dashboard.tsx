import { useDashboardStore } from '@/store/dashboardStore'
import { useAuthStore } from '@/store/authStore'
import { Chip } from '@/components/ui'
import DeploymentPicker from './DeploymentPicker'
import AppHeader from '@/components/layout/AppHeader'
import { RevenueTab, TransactionsTab, NetworkTab } from './tabs/RevenueTab'
import { KPIStrip } from './PeriodSelector'
import { MarketplaceOffers } from '@/components/marketplace/Marketplace'
import type { DashboardTab } from '@/types'

const TABS: { id: DashboardTab; label: string }[] = [
  { id: 'deployments', label: 'Deployments' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'network', label: 'Network' },
  { id: 'transactions', label: 'Transactions' },
]

export default function Dashboard() {
  const { activeTab, setActiveTab } = useDashboardStore()
  useAuthStore()

  return (
    <div className="min-h-dvh bg-surface-base flex flex-col w-full">
      {/* Date range buttons (PeriodSelector) are hidden until the backend can filter
          figures by date; render <PeriodSelector /> under the header again to bring them back. */}
      <AppHeader />

      {/* KPI strip */}
      <div className="bg-surface-1 border-b border-border px-4 md:px-6 py-3 flex flex-col gap-2">
        <KPIStrip />
      </div>

      {/* Tabs */}
      <div className="tabs-scroll bg-surface-1 border-b border-border flex overflow-x-auto px-4 md:px-6">
        {TABS.map((tab) => (
          <Chip
            key={tab.id}
            label={tab.label}
            active={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          />
        ))}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-3 flex flex-col gap-3 safe-bottom">
        {/* The Deployments tab places the deployment picker above its radio buttons;
            the other tabs show it first. */}
        {activeTab !== 'deployments' && <div className="flex md:max-w-md"><DeploymentPicker /></div>}
        {/* The marketplace's offers, with a funding-status filter. */}
        {activeTab === 'deployments' && <MarketplaceOffers />}
        {activeTab === 'revenue' && <RevenueTab />}
        {activeTab === 'network' && <NetworkTab />}
        {activeTab === 'transactions' && <TransactionsTab />}
      </div>
    </div>
  )
}