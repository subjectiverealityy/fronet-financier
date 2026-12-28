import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { getMyPositions } from '@/lib/api'
import type { InvestorPositions } from '@/types'

export interface FundedDeployment {
  id: string
  name: string
  location: string
  color: string // for the dots next to each deployment
}

const COLORS = ['#03c9a6', '#3d8eff', '#f5a623', '#a78bfa', '#f472b6', '#facc15']
const EMPTY: InvestorPositions = { revenue_share: [], fixed_return: [] }

// What the investor holds, and the deployments they've funded (in the order they
// first appear). The deployment picker lists only these. No positions means a new
// investor who hasn't funded anything yet.
export function usePositions() {
  const { user } = useAuthStore()
  const query = useQuery({
    // Keyed by user id so a different account never sees cached positions.
    queryKey: ['positions', user?.id],
    queryFn: getMyPositions,
    enabled: !!user,
  })
  const positions = query.data ?? EMPTY

  const byId = new Map<string, FundedDeployment>()
  for (const p of [...positions.revenue_share, ...positions.fixed_return]) {
    if (byId.has(p.deployment_id)) continue
    byId.set(p.deployment_id, {
      id: p.deployment_id,
      name: p.deployment_name,
      location: p.location,
      color: COLORS[byId.size % COLORS.length],
    })
  }
  const deployments = [...byId.values()]

  return {
    ...query,
    positions,
    deployments,
    hasPositions: deployments.length > 0,
    deploymentIds: deployments.map((d) => d.id),
  }
}
