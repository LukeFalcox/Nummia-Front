import type { PlanOverview } from '#/api/types'
import { parseISODate, todayISO } from '#/lib/utils'

/** Dias que faltam do teste grátis (0 = último dia). `null` fora do teste. */
export function trialDaysLeft(plan: PlanOverview | undefined) {
  if (plan?.premiumSource !== 'TRIAL' || !plan.trialEndsOn) return null
  const ms =
    parseISODate(plan.trialEndsOn).getTime() -
    parseISODate(todayISO()).getTime()
  return Math.max(0, Math.round(ms / 86_400_000))
}

export function trialCountdown(days: number) {
  if (days === 0) return 'termina hoje'
  return days === 1 ? 'falta 1 dia' : `faltam ${days} dias`
}
