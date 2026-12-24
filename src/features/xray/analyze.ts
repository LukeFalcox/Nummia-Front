import {
  categorize,
  CATEGORY_COLORS,
  isCardPayment,
  isInvestment,
} from './categorize'
import type { ExpenseCategory } from './categorize'
import { normalize } from './statement-parser'
import type { Statement, StatementRow } from './statement-parser'

export interface Expense {
  date: string
  description: string
  /** Em centavos, sempre positivo. */
  cents: number
  category: ExpenseCategory
}

export interface CategoryTotal {
  name: ExpenseCategory
  color: string
  cents: number
  /** 0 a 100 */
  percentage: number
}

export interface RecurringCharge {
  name: string
  /** Última cobrança. */
  cents: number
  yearlyCents: number
}

export interface SmallSpending {
  label: string
  count: number
  cents: number
  /** Projeção para 12 meses, no ritmo do extrato. */
  yearlyCents: number
}

export interface Outlier extends Expense {
  /** Quantas vezes acima do gasto típico da categoria. */
  times: number
}

export interface XrayReport {
  kind: Statement['kind']
  from: string
  to: string
  expenseCents: number
  incomeCents: number
  expenseCount: number
  categories: Array<CategoryTotal>
  recurring: Array<RecurringCharge>
  small: Array<SmallSpending>
  largest: Array<Expense>
  outliers: Array<Outlier>
  /** Pagamentos de fatura no extrato da conta: gastos que não dá para detalhar. */
  cardPaymentCents: number
}

const DAY_MS = 24 * 60 * 60 * 1000
const DAYS_PER_MONTH = 365 / 12

/**
 * Compra parcelada: "Loja - Parcela 3 de 10" ou, só na fatura, "Loja 3/10". No extrato da
 * conta, "05/12" no fim da descrição costuma ser a data.
 */
function isInstallment(description: string, kind: Statement['kind']): boolean {
  return (
    /\bparc(ela)?\b/i.test(description) ||
    (kind === 'card' && /\b\d{1,2} ?(\/|de) ?\d{1,2}$/i.test(description))
  )
}

const SMALL_GROUPS: Array<[string, RegExp]> = [
  ['Delivery', /\b(ifood|ifd|rappi|aiqfome|ze delivery)/],
  [
    'Transporte por aplicativo',
    /\b(uber(?! ?eats)|99 ?app|99 ?(pop|taxi|tecnologia)|99\b|cabify)/,
  ],
  [
    'Padaria, café e lanche',
    /\b(padaria|panificadora|cafe|cafeteria|lanchonete|lanches|sorvet|acai|mcdonald|bk\b|subway|burger)/,
  ],
]
/** Outras compras até este valor também entram na soma dos pequenos gastos. */
export const SMALL_LIMIT_CENTS = 3000

const OUTLIER_MIN_CENTS = 10000
/** Nestas categorias cabe de tudo: não existe um gasto "típico" para comparar. */
const NO_TYPICAL: Array<ExpenseCategory> = [
  'Pix e transferências',
  'Outras despesas',
  'Moradia',
]

const sum = (items: Array<{ cents: number }>) =>
  items.reduce((total, item) => total + item.cents, 0)

const time = (date: string) => Date.parse(`${date}T00:00:00Z`)

function median(values: Array<number>): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

export function analyze({ kind, rows }: Statement): XrayReport {
  const out = rows.filter((r) => r.cents < 0 && !isInvestment(r.description))
  const cardPayments =
    kind === 'bank' ? out.filter((r) => isCardPayment(r.description)) : []
  const expenses: Array<Expense> = out
    .filter((r) => !cardPayments.includes(r))
    .map((r) => ({
      date: r.date,
      description: r.description,
      cents: -r.cents,
      category: categorize(r.description),
    }))

  // Na fatura, a parcela pode vir com a data da compra, de meses atrás.
  const current = rows.filter((r) => !isInstallment(r.description, kind))
  const dates = (current.length ? current : rows).map((r) => r.date).sort()
  const [from, to] = [dates[0], dates[dates.length - 1]]
  const days = Math.round((time(to) - time(from)) / DAY_MS) + 1
  // Período curto não vira projeção inflada: conta como um mês inteiro.
  const months = Math.max(1, days / DAYS_PER_MONTH)

  const recurring = findRecurring(
    expenses.filter((e) => !isInstallment(e.description, kind)),
  )
  const recurringItems = new Set(recurring.flatMap((r) => r.items))
  const total = sum(expenses)

  return {
    kind,
    from,
    to,
    expenseCents: total,
    // Na fatura, o que entra é pagamento e estorno, não receita.
    incomeCents:
      kind === 'card'
        ? 0
        : sum(rows.filter((r) => r.cents > 0 && !isRedemption(r))),
    expenseCount: expenses.length,
    categories: totalsByCategory(expenses, total),
    recurring: recurring.map(({ items: _, ...charge }) => charge),
    small: findSmall(
      expenses.filter((e) => !recurringItems.has(e)),
      months,
    ),
    largest: [...expenses].sort((a, b) => b.cents - a.cents).slice(0, 5),
    outliers: findOutliers(expenses.filter((e) => !recurringItems.has(e))),
    cardPaymentCents: -sum(cardPayments),
  }
}

/** Resgate de investimento: dinheiro que já era da pessoa. */
function isRedemption(row: StatementRow): boolean {
  return /\b(resgate|resg|resgatad[oa]|retirada (da|de) caixinha)\b/.test(
    normalize(row.description),
  )
}

function totalsByCategory(
  expenses: Array<Expense>,
  total: number,
): Array<CategoryTotal> {
  const totals = new Map<ExpenseCategory, number>()
  for (const e of expenses)
    totals.set(e.category, (totals.get(e.category) ?? 0) + e.cents)
  return [...totals]
    .map(([name, cents]) => ({
      name,
      cents,
      color: CATEGORY_COLORS[name],
      percentage: (cents / total) * 100,
    }))
    .sort((a, b) => b.cents - a.cents)
}

/** Palavras do banco em volta do nome de quem cobrou. */
const BANK_WORDS =
  /\b(compra|compras|no|na|de|do|da|em|com|cartao|debito|debit|credito|aut|automatico|pagamento|pagto|pgto|pag|enviad[oa]|realizad[oa]|efetuad[oa]|transferencia|pix|ted|doc|boleto|para|pelo|via|qr|code|dl|ebn|br|sa|ltda|brasil|sao paulo)\b/g

/** Nome sem datas, códigos e palavras do banco: junta as cobranças da mesma empresa. */
function merchantKey(description: string): string {
  return normalize(description)
    .replace(/\d+/g, ' ')
    .replace(/[^a-z& ]/g, ' ')
    .replace(BANK_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** O nome como veio no extrato, com acentos, sem as palavras que a chave descarta. */
function merchantName(description: string, key: string): string {
  const kept = new Set(key.split(' '))
  return description
    .split(/[^\p{L}&]+/u)
    .filter((word) => kept.has(normalize(word)))
    .slice(0, 4)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

/** Voltar todo mês ao mesmo mercado ou posto é hábito, não cobrança: só com valor igual. */
const HABITS: Array<ExpenseCategory> = [
  'Alimentação',
  'Transporte',
  'Compras',
  'Saúde',
  'Lazer',
]

/**
 * Assinaturas conhecidas (basta uma cobrança) e cobranças que se repetem: mesma empresa,
 * um mês depois da outra e com valor parecido.
 */
function findRecurring(
  expenses: Array<Expense>,
): Array<RecurringCharge & { items: Array<Expense> }> {
  const groups = new Map<string, Array<Expense>>()
  for (const e of expenses) {
    const key = merchantKey(e.description)
    if (key.length < 3) continue
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const found = []
  for (const [key, group] of groups) {
    const items = [...group].sort((a, b) => a.date.localeCompare(b.date))
    const last = items[items.length - 1]
    if (last.category !== 'Assinaturas' && !isMonthly(items)) continue
    found.push({
      name: merchantName(last.description, key),
      cents: last.cents,
      yearlyCents: last.cents * 12,
      items,
    })
  }
  return found.sort((a, b) => b.cents - a.cents)
}

function isMonthly(items: Array<Expense>): boolean {
  if (items.length < 2) return false
  const tolerance = HABITS.includes(items[0].category) ? 0 : 0.15
  return items.slice(1).every((item, i) => {
    const gap = (time(item.date) - time(items[i].date)) / DAY_MS
    const change = Math.abs(item.cents - items[i].cents) / items[i].cents
    return gap >= 25 && gap <= 36 && change <= tolerance
  })
}

function findSmall(
  expenses: Array<Expense>,
  months: number,
): Array<SmallSpending> {
  const groups = new Map<string, Array<Expense>>()
  for (const e of expenses) {
    const text = normalize(e.description)
    const label =
      SMALL_GROUPS.find(([, rule]) => rule.test(text))?.[0] ??
      (e.cents <= SMALL_LIMIT_CENTS && e.category !== 'Contas e serviços'
        ? 'Outras compras de até R$ 30'
        : null)
    if (label) groups.set(label, [...(groups.get(label) ?? []), e])
  }
  return (
    [...groups]
      // Um pedido isolado não é hábito.
      .filter(([, items]) => items.length >= 2)
      .map(([label, items]) => ({
        label,
        count: items.length,
        cents: sum(items),
        yearlyCents: Math.round((sum(items) / months) * 12),
      }))
      .sort((a, b) => b.cents - a.cents)
  )
}

/**
 * Gastos de pelo menos três vezes o típico (mediana) da própria categoria. Se a pessoa
 * gastou parecido no mesmo lugar outra vez (o tanque cheio, a compra do mês), é o normal dela.
 */
function findOutliers(expenses: Array<Expense>): Array<Outlier> {
  const byCategory = new Map<ExpenseCategory, Array<Expense>>()
  for (const e of expenses)
    if (!NO_TYPICAL.includes(e.category))
      byCategory.set(e.category, [...(byCategory.get(e.category) ?? []), e])
  const usual = (e: Expense) =>
    expenses.some(
      (other) =>
        other !== e &&
        other.cents >= e.cents / 2 &&
        merchantKey(other.description) === merchantKey(e.description),
    )
  return [...byCategory.values()]
    .filter((items) => items.length >= 5)
    .flatMap((items) => {
      const typical = median(items.map((i) => i.cents))
      return items
        .filter(
          (i) =>
            i.cents >= OUTLIER_MIN_CENTS && i.cents >= typical * 3 && !usual(i),
        )
        .map((i) => ({ ...i, times: i.cents / typical }))
    })
    .sort((a, b) => b.times - a.times)
    .slice(0, 3)
}
