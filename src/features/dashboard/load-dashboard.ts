import { analysisApi, dashboardApi } from '#/api/api'
import type { PersonParam } from '#/api/types'

export const dashboardKey = (month: string, person?: PersonParam) =>
  `dashboard|${month}|${person ?? ''}`

export async function loadDashboard(month: string, person?: PersonParam) {
  const [dashboard, recommendations] = await Promise.all([
    dashboardApi.get(month, person),
    analysisApi.recommendations(month).catch(() => []),
  ])
  return { dashboard, recommendations }
}
