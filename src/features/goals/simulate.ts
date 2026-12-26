/** Limite da simulação: mais que isso é tratado como "não chega". */
export const MAX_MONTHS = 60 * 12

/**
 * Meses até o saldo chegar ao alvo, investindo `monthly` todo mês e reinvestindo os proventos
 * (`rate`, em % ao mês). Ausente se não chega em 60 anos.
 */
export function monthsToReach(
  balance: number,
  monthly: number,
  rate: number,
  target: number,
): number | undefined {
  let current = balance
  for (let month = 0; month <= MAX_MONTHS; month++) {
    if (current >= target) return month
    current = current * (1 + rate / 100) + monthly
  }
  return undefined
}

/** Quanto investir por mês para chegar ao alvo em `months` meses, reinvestindo os proventos. */
export function monthlyToReach(
  balance: number,
  rate: number,
  target: number,
  months: number,
): number {
  const r = rate / 100
  const growth = (1 + r) ** months
  const missing = target - balance * growth
  return Math.max(0, r === 0 ? missing / months : (missing * r) / (growth - 1))
}

/** Quanto precisa estar investido para render `income` por mês. */
export function balanceForIncome(income: number, rate: number) {
  return rate > 0 ? (income / rate) * 100 : Infinity
}

/** Meses completos entre duas datas. */
export function monthsBetween(from: Date, to: Date) {
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 +
    to.getMonth() -
    from.getMonth()
  return to.getDate() < from.getDate() ? months - 1 : months
}

export const MAX_RATE = 5

/** Quanto a carteira paga de proventos por mês hoje, em % do que está investido. */
export function portfolioRate(
  passiveIncome: number | undefined,
  balance: number,
) {
  if (!passiveIncome || balance <= 0) return undefined
  const rate = (passiveIncome / balance) * 100
  return rate <= MAX_RATE ? Math.round(rate * 100) / 100 : undefined
}

export function duration(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [
    years > 0 && `${years} ${years === 1 ? 'ano' : 'anos'}`,
    rest > 0 && `${rest} ${rest === 1 ? 'mês' : 'meses'}`,
  ]
    .filter(Boolean)
    .join(' e ')
}

/** O que a pessoa informou nas simulações da meta. Fica só no aparelho. */
export interface SavedPlan {
  monthly?: string
  birth?: string
}

const storageKey = (goalId: string) => `nummia.simulator.${goalId}`

export function loadPlan(goalId: string): SavedPlan {
  try {
    return JSON.parse(
      localStorage.getItem(storageKey(goalId)) ?? '{}',
    ) as SavedPlan
  } catch {
    return {}
  }
}

export function savePlan(goalId: string, plan: SavedPlan) {
  try {
    localStorage.setItem(storageKey(goalId), JSON.stringify(plan))
  } catch {
    // sem localStorage: vale só até fechar a janela
  }
}
