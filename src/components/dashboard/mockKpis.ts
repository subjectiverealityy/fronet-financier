// Placeholder data for everything the investor dashboard endpoint doesn't cover:
// the network revenue figures for the (hidden) KPI grid and the payout balance.
// Per-deployment earnings now live in the sample positions (samplePositions.ts).
export const MOCK_KPIS = {
  financierEarnings: 112860,
  financierSharePct: 40,
  myStakePct: 15,
  grossRevenue: 282149,
  netRevenue: 275916,
  successfulTxns: 101,
  totalTxns: 118,
  wifiUsers: 48,
  failedTxns: 17,
  paystackFees: 6233,
  payoutBalance: 173790,
  payoutStatus: 'none' as 'none' | 'pending',
}
