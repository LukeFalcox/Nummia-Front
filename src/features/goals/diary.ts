import type {
  ContributionPlan,
  ContributionPlanItem,
  ContributionPlanRequest,
} from '#/api/types'
import { simulate } from '#/features/investments/calculators'
import type { YearPoint } from '#/features/investments/calculators'
import { parseAmount } from '#/lib/utils'

/** O plano do mês como está nos campos: textos, para não mexer no que a pessoa digita. */
export interface DraftItem {
  id: string
  name: string
  amount: string
  rate: string
  /** Ausente enquanto "Já investi" está desmarcado. */
  invested?: string
}
export interface Draft {
  total: string
  note: string
  items: Array<DraftItem>
}

export const MAX_ITEMS = 30
const MAX_AMOUNT = 1_000_000_000

/** Número em um campo, com ponto de milhar: 5.000 ou 2.900,5. */
export const toField = (value?: number) =>
  value?.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) ?? ''

/** Valor em reais: vazio vale zero; ausente se for inválido. */
export function readAmount(text: string) {
  const value = text.trim() ? parseAmount(text) : 0
  return value >= 0 && value <= MAX_AMOUNT
    ? Math.round(value * 100) / 100
    : undefined
}

/** Taxa em % ao ano: null se está vazia, ausente se for inválida. */
export function readRate(text: string) {
  if (!text.trim()) return null
  const value = parseAmount(text)
  return value >= 0 && value <= 100 ? Math.round(value * 100) / 100 : undefined
}

export function toDraft(plan: ContributionPlanRequest): Draft {
  return {
    total: plan.totalAmount ? toField(plan.totalAmount) : '',
    note: plan.note ?? '',
    items: plan.items.map((i) => ({
      id: crypto.randomUUID(),
      name: i.name,
      amount: i.amount ? toField(i.amount) : '',
      rate: toField(i.annualRate),
      invested:
        i.investedAmount === undefined ? undefined : toField(i.investedAmount),
    })),
  }
}

/** O plano pronto para gravar, ou ausente se algum campo é inválido. */
export function readDraft(draft: Draft): ContributionPlanRequest | undefined {
  const totalAmount = readAmount(draft.total)
  if (totalAmount === undefined) return undefined
  const items: Array<ContributionPlanItem> = []
  for (const i of draft.items) {
    const amount = readAmount(i.amount)
    const rate = readRate(i.rate)
    const invested = i.invested === undefined ? null : readAmount(i.invested)
    if (amount === undefined || rate === undefined || invested === undefined)
      return undefined
    items.push({
      name: i.name.trim(),
      amount,
      ...(rate !== null && { annualRate: rate }),
      ...(invested !== null && { investedAmount: invested }),
    })
  }
  return { totalAmount, note: draft.note.trim() || undefined, items }
}

/** O mesmo plano para outro mês: sem a anotação nem o que já foi investido. */
export function repeatDraft(draft: Draft): Draft {
  return {
    total: draft.total,
    note: '',
    items: draft.items.map((i) => ({
      ...i,
      id: crypto.randomUUID(),
      invested: undefined,
    })),
  }
}

export const allocated = (plan?: ContributionPlanRequest) =>
  plan?.items.reduce((sum, i) => sum + i.amount, 0) ?? 0
export const invested = (plan?: ContributionPlanRequest) =>
  plan?.items.reduce((sum, i) => sum + (i.investedAmount ?? 0), 0) ?? 0
/** Quanto a pessoa pretende investir no mês (a soma da divisão, se não deu o total). */
export const planned = (plan?: ContributionPlanRequest) =>
  plan ? plan.totalAmount || allocated(plan) : 0
/** O que ainda falta investir dos itens não marcados. */
export const pending = (plan: ContributionPlanRequest) =>
  plan.items.reduce(
    (sum, i) => sum + (i.investedAmount === undefined ? i.amount : 0),
    0,
  )

/**
 * Quanto a divisão do mês vira com o tempo, antes de impostos: cada item rende a sua taxa e,
 * sem taxa, não rende. Com `repeat`, o mesmo aporte é feito no começo de cada mês.
 */
export function estimate(
  items: Array<Pick<ContributionPlanItem, 'amount' | 'annualRate'>>,
  months: number,
  repeat: boolean,
): YearPoint {
  let balance = 0
  let total = 0
  for (const { amount, annualRate = 0 } of items) {
    total += repeat ? amount * months : amount
    balance += simulate(
      { initial: amount, monthly: repeat ? amount : 0, months },
      annualRate,
    ).gross
    // A conta aporta no fim do mês: o último seria o primeiro do mês seguinte.
    if (repeat) balance -= amount
  }
  return { month: months, invested: total, balance }
}

/** O gráfico: de 3 em 3 meses no primeiro ano, de ano em ano nos prazos maiores. */
export function estimatePoints(
  items: Array<Pick<ContributionPlanItem, 'amount' | 'annualRate'>>,
  years: number,
  repeat: boolean,
) {
  const months =
    years === 1
      ? [3, 6, 9, 12]
      : Array.from({ length: years }, (_, i) => (i + 1) * 12)
  return months.map((m) => estimate(items, m, repeat))
}

/**
 * Quanto os aportes do plano somam à meta depois de `months` meses. Com `alreadyIn`, o que foi
 * marcado como investido já está no valor da meta: dele, só o rendimento é novo.
 */
export function goalGain(
  plan: ContributionPlanRequest,
  months: number,
  repeat: boolean,
  alreadyIn: boolean,
) {
  const counted = alreadyIn ? allocated(plan) - pending(plan) : 0
  return estimate(plan.items, months, repeat).balance - counted
}

const GOAL_KEY = 'nummia.diary.goal'

/** A meta escolhida embaixo do gráfico. Fica só no aparelho. */
export function loadDiaryGoal() {
  try {
    return localStorage.getItem(GOAL_KEY) ?? undefined
  } catch {
    return undefined
  }
}

export function saveDiaryGoal(goalId: string) {
  try {
    localStorage.setItem(GOAL_KEY, goalId)
  } catch {
    // sem localStorage: vale só até sair da tela
  }
}

export type Drafts = Record<string, Draft | undefined>
export const toDrafts = (plans: Array<ContributionPlan>): Drafts =>
  Object.fromEntries(plans.map((p) => [p.month, toDraft(p)]))
