import { useEffect, useId } from 'react'
import { useDashboardStore } from '@/store/dashboardStore'
import { usePositions } from '@/hooks/usePositions'

// Deployment filter for the Revenue, Network and Transactions tabs. Lists only
// deployments the investor has funded and always shows one, starting with the first.
// Hidden for a new investor with nothing funded. A native select, so phones use
// their own picker.
export default function DeploymentPicker() {
  const { selectedView, setSelectedView } = useDashboardStore()
  const { deployments, isSuccess } = usePositions()
  const selectId = useId()
  const isFunded = deployments.some((d) => d.id === selectedView)
  const isValid = isFunded
  const fallback = deployments[0]?.id

  // Coming from "All deployments" (or a deployment no longer held), pick a valid one.
  useEffect(() => {
    if (isSuccess && !isValid && fallback) setSelectedView(fallback)
  }, [isSuccess, isValid, fallback, setSelectedView])

  if (deployments.length === 0) return null

  return (
    <div className="relative flex-1 min-w-0">
      <label htmlFor={selectId} className="sr-only">Filter by deployment</label>
      <select
        id={selectId}
        value={isValid ? selectedView : fallback}
        onChange={(e) => setSelectedView(e.target.value)}
        className="w-full appearance-none truncate rounded-pill border border-border-strong bg-surface-2 py-2 pl-4 pr-10 text-sm font-medium text-text-primary cursor-pointer focus:border-brand focus:outline-none"
      >
        {deployments.map((d) => (
          <option key={d.id} value={d.id}>{d.name}, {d.location}</option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary"
        fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </div>
  )
}
