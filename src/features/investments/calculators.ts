/**
 * Contas das calculadoras de investimento. Todas simulam mês a mês, com o aporte no fim de
 * cada mês (o último ainda não rendeu). Taxas em % ao ano; prazo em meses.
 */

/** Taxas de mercado em % ao ano, usadas nas calculadoras e no relatório. Atualize todas juntas. */
export const MARKET = {
  date: 'dezembro de 2026',
  selic: 13.75,
  cdi: 13.65,
  /** IPCA de 12 meses. */
  inflation: 4.82,
}

export interface Plan {
  initial: number
  monthly: number
  months: number
}

export interface YearPoint {
  /** Meses desde o início: 0, 12, 24... e o fim do prazo. */
  month: number
  invested: number
  /** Saldo antes de impostos e taxas. */
  balance: number
}

export interface Simulation {
  invested: number
  /** Saldo bruto no fim. */
  gross: number
  incomeTax: number
  /** Taxa de custódia da B3 (só no Tesouro Direto). */
  custodyFee: number
  net: number
  points: Array<YearPoint>
}

export const MAX_MONTHS = 50 * 12

/** Taxa mensal que, composta por 12 meses, dá a anual. As duas em fração (0,1 = 10%). */
function monthlyFactor(annualRate: number) {
  return (1 + annualRate / 100) ** (1 / 12)
}

/** Imposto de renda da renda fixa (Lei 11.033/2004), em fração, pelo tempo aplicado. */
export function regressiveTax(months: number) {
  const days = (months * 365.25) / 12
  if (days <= 180) return 0.225
  if (days <= 360) return 0.2
  if (days <= 720) return 0.175
  return 0.15
}

/** Taxa de um título que paga um percentual do CDI, em % ao ano. */
export function percentOfCdi(cdi: number, percent: number) {
  const daily = (1 + cdi / 100) ** (1 / 252) - 1
  return ((1 + (daily * percent) / 100) ** 252 - 1) * 100
}

/** Inflação mais juro real, em % ao ano. */
export function inflationPlus(inflation: number, real: number) {
  return ((1 + inflation / 100) * (1 + real / 100) - 1) * 100
}

/** Quanto um valor futuro compra em dinheiro de hoje. */
export function presentValue(value: number, inflation: number, months: number) {
  return value / monthlyFactor(inflation) ** months
}

/** Custódia da B3: 0,20% ao ano; no Tesouro Selic, só sobre o que passa de R$ 10 mil. */
const CUSTODY_RATE = 0.002
const CUSTODY_FREE_SELIC = 10_000

export type Tax =
  /** Sem imposto. */
  | 'none'
  /** Tabela regressiva: CDB e Tesouro Direto. */
  | 'regressive'
  /** LCI/LCA emitida a partir de 2027: 5% (Lei 15.588/2026). */
  | 'lci'
  /** O valor inicial está em LCI/LCA emitida até 2026, isenta; os aportes compram títulos novos. */
  | 'lciInitialExempt'

const LCI_TAX = 0.05

function taxRate(tax: Tax, heldMonths: number, isInitial: boolean) {
  if (tax === 'regressive') return regressiveTax(heldMonths)
  if (tax === 'lci') return LCI_TAX
  if (tax === 'lciInitialExempt') return isInitial ? 0 : LCI_TAX
  return 0
}

export function simulate(
  { initial, monthly, months }: Plan,
  annualRate: number,
  {
    tax = 'none',
    custody = 'none',
  }: { tax?: Tax; custody?: 'none' | 'treasury' | 'selic' } = {},
): Simulation {
  const factor = monthlyFactor(annualRate)
  const points: Array<YearPoint> = [
    { month: 0, invested: initial, balance: initial },
  ]
  let balance = initial
  let custodyFee = 0
  for (let month = 1; month <= months; month++) {
    balance *= factor
    if (custody !== 'none') {
      const free = custody === 'selic' ? CUSTODY_FREE_SELIC : 0
      custodyFee += (Math.max(0, balance - free) * CUSTODY_RATE) / 12
    }
    balance += monthly
    if (month % 12 === 0 || month === months)
      points.push({ month, invested: initial + monthly * month, balance })
  }

  // Cada aporte paga imposto pelo tempo que ficou aplicado.
  let incomeTax = initial * (factor ** months - 1) * taxRate(tax, months, true)
  for (let held = 0; held < months; held++)
    incomeTax += monthly * (factor ** held - 1) * taxRate(tax, held, false)

  return {
    invested: initial + monthly * months,
    gross: balance,
    incomeTax,
    custodyFee,
    net: balance - incomeTax - custodyFee,
    points,
  }
}

export interface DividendSimulation {
  invested: number
  /** Valor da carteira no fim. */
  balance: number
  /** Soma dos proventos recebidos no período. */
  received: number
  /** Proventos do mês seguinte ao fim do prazo. */
  monthlyIncome: number
  points: Array<YearPoint>
}

export interface DividendRates {
  /** Proventos em 12 meses sobre o valor investido, em %. */
  yield: number
  /** Valorização das cotas ou ações, em % ao ano. Pode ser negativa. */
  growth: number
  reinvest: boolean
}

/** Um mês da carteira: valoriza, paga os proventos do mês e recebe o aporte. */
function dividendMonth(balance: number, monthly: number, rates: DividendRates) {
  const received = (balance * rates.yield) / 100 / 12
  return {
    received,
    balance:
      balance * monthlyFactor(rates.growth) +
      (rates.reinvest ? received : 0) +
      monthly,
  }
}

export function simulateDividends(
  { initial, monthly, months }: Plan,
  rates: DividendRates,
): DividendSimulation {
  let balance = initial
  let received = 0
  const points: Array<YearPoint> = [{ month: 0, invested: initial, balance }]
  for (let month = 1; month <= months; month++) {
    const next = dividendMonth(balance, monthly, rates)
    balance = next.balance
    received += next.received
    if (month % 12 === 0 || month === months)
      points.push({ month, invested: initial + monthly * month, balance })
  }
  return {
    invested: initial + monthly * months,
    balance,
    received,
    monthlyIncome: (balance * rates.yield) / 100 / 12,
    points,
  }
}

/** Quanto precisa estar investido para receber `income` por mês. */
export function balanceForMonthlyIncome(income: number, annualYield: number) {
  return annualYield > 0 ? (income * 12) / (annualYield / 100) : undefined
}

/** Meses até a carteira chegar ao alvo. Ausente se não chega em 50 anos. */
export function monthsToBalance(
  { initial, monthly }: Omit<Plan, 'months'>,
  rates: DividendRates,
  target: number,
) {
  let balance = initial
  for (let month = 0; month <= MAX_MONTHS; month++) {
    if (balance >= target) return month
    balance = dividendMonth(balance, monthly, rates).balance
  }
  return undefined
}

/** Aporte por mês para a carteira chegar ao alvo no fim do prazo, arredondado para cima. */
export function monthlyToBalance(
  { initial, months }: Omit<Plan, 'monthly'>,
  rates: DividendRates,
  target: number,
) {
  const fromInitial = simulateDividends({ initial, monthly: 0, months }, rates)
  const perReal = simulateDividends({ initial: 0, monthly: 1, months }, rates)
  const missing = Math.max(0, target - fromInitial.balance)
  return Math.max(0, Math.ceil((missing / perReal.balance) * 100 - 1e-6) / 100)
}
