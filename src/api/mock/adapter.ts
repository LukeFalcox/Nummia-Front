/**
 * Back-end simulado para o modo demonstração. Implementa os mesmos endpoints,
 * formatos e erros (ProblemDetail) do Nummia-Back, em memória, para que as telas
 * funcionem sem servidor (modo demonstração). NÃO é usado com VITE_API_URL definida.
 */
import { AxiosError, AxiosHeaders } from 'axios'
import type {
  AxiosAdapter,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios'
import type {
  Account,
  CardSummary,
  AccountRequest,
  Anomaly,
  AuthResponse,
  Bill,
  BillMatch,
  BillRequest,
  Budget,
  BudgetRequest,
  BudgetSuggestion,
  CategoryComparison,
  CategoryRequest,
  CategoryShare,
  ChatResponse,
  FinancialSummary,
  Goal,
  GoalRequest,
  CompanyData,
  ContributionPlanRequest,
  FundData,
  Investment,
  InvestmentIncome,
  InvestmentRequest,
  InvestmentSummary,
  InvestmentType,
  Invoice,
  MonthlyTotal,
  Page,
  PayBillRequest,
  PeriodComparison,
  Recommendation,
  Transaction,
  TransactionRequest,
} from '../types'
import { db, toISODate, toYearMonth, uuid } from './db'
import type {
  StoredAccount,
  StoredBill,
  StoredGoal,
  StoredTransaction,
} from './db'

// ---------- infraestrutura ----------

class HttpError extends Error {
  constructor(
    public status: number,
    public detail: string,
    public errors?: Record<string, string>,
  ) {
    super(detail)
  }
}

const titles: Record<number, string> = {
  400: 'Dados inválidos',
  401: 'Não autorizado',
  404: 'Não encontrado',
  409: 'Conflito',
  422: 'Regra de negócio violada',
}

function validate(errors: Record<string, string>) {
  if (Object.keys(errors).length > 0)
    throw new HttpError(400, 'Um ou mais campos são inválidos.', errors)
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round1 = (n: number) => Math.round(n * 10) / 10
const today = () => toISODate(new Date())
const currentMonth = () => toYearMonth(new Date())

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  return toYearMonth(new Date(y, m - 1 + delta, 1))
}

function compact<T extends object>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== null),
  ) as T
}

// ---------- cálculos (no produto real, feitos pelo Back-End) ----------

function balanceOf(account: StoredAccount) {
  const limit = today()
  let balance = account.initialBalance
  for (const t of db.transactions) {
    if (t.date > limit) continue
    if (t.accountId === account.id)
      balance += t.type === 'INCOME' ? t.amount : -t.amount
    if (t.type === 'TRANSFER' && t.destinationAccountId === account.id)
      balance += t.amount
  }
  return round2(balance)
}

const toAccount = (a: StoredAccount): Account =>
  compact({
    ...a,
    currentBalance: balanceOf(a),
    card: a.type === 'CREDIT_CARD' ? cardSummary(a) : undefined,
  })

/** Mesma regra do back-end (AccountService.cardSummary). */
function cardSummary(a: StoredAccount): CardSummary {
  const now = today()
  const month = currentInvoiceMonth(a)
  const open = invoicePeriod(month, a.closingDay, a.dueDay)
  const spent = (from: string, to: string) =>
    db.transactions
      .filter(
        (t) =>
          t.accountId === a.id &&
          t.type !== 'TRANSFER' &&
          t.date >= from &&
          t.date <= to,
      )
      .reduce((s, t) => s + (t.type === 'EXPENSE' ? t.amount : -t.amount), 0)
  const debt = -balanceOf(a)
  const future = spent('0000', '9999') - spent('0000', now)
  let openTotal = spent(open.start, open.end)
  let closed = debt - spent(open.start, now)
  if (closed < 0) {
    openTotal += closed
    closed = 0
  } else if (openTotal < 0) {
    closed += openTotal
    openTotal = 0
  }
  const committed = Math.max(0, debt + future)
  return compact({
    openInvoice: round2(Math.max(0, openTotal)),
    openDueDate: open.dueDate,
    closedInvoice: round2(Math.max(0, closed)),
    closedDueDate: invoicePeriod(shiftMonth(month, -1), a.closingDay, a.dueDay)
      .dueDate,
    committed: round2(committed),
    availableLimit:
      a.creditLimit === undefined
        ? undefined
        : round2(Math.max(0, a.creditLimit - committed)),
  })
}

function findAccount(id: string) {
  const account = db.accounts.find((a) => a.id === id)
  if (!account) throw new HttpError(404, 'Conta não encontrada.')
  return account
}

function findCategory(id: string) {
  const category = db.categories.find((c) => c.id === id)
  if (!category) throw new HttpError(404, 'Categoria não encontrada.')
  return category
}

function toTransaction(t: StoredTransaction): Transaction {
  const { accountId, destinationAccountId, categoryId, ...rest } = t
  const account = db.accounts.find((a) => a.id === accountId)
  const destination = db.accounts.find((a) => a.id === destinationAccountId)
  const category = db.categories.find((c) => c.id === categoryId)
  return compact({
    ...rest,
    ownMoney: outsideTotals(t),
    account: { id: accountId, name: account?.name ?? '—' },
    destinationAccount: destination
      ? { id: destination.id, name: destination.name }
      : undefined,
    category: category
      ? compact({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
        })
      : undefined,
  })
}

const isBroker = (accountId?: string) =>
  db.accounts.find((a) => a.id === accountId)?.type === 'INVESTMENT'

/** Só o dia a dia do banco: sem o que fica fora dos totais e sem a conta da corretora. */
const isDaily = (t: StoredTransaction) =>
  !outsideTotals(t) &&
  !(
    t.type === 'TRANSFER' &&
    (isBroker(t.accountId) || isBroker(t.destinationAccountId))
  )

/**
 * Fora das receitas e despesas: vale o que a pessoa disse; se não disse, a receita de
 * investimentos e tudo da corretora ficam fora (a mesma regra do Nummia-Back).
 */
function outsideTotals(t: StoredTransaction) {
  if (t.type === 'TRANSFER') return false
  if (t.ownMoney !== undefined) return t.ownMoney
  if (isBroker(t.accountId)) return true
  return (
    t.type === 'INCOME' &&
    db.categories.find((c) => c.id === t.categoryId)?.name.toLowerCase() ===
      'investimentos'
  )
}

/** Receitas e despesas do mês, sem o que fica fora dos totais. */
const inMonth = (month: string) =>
  db.transactions.filter((t) => t.date.startsWith(month) && !outsideTotals(t))

function ownMoney(month: string, type: 'INCOME' | 'EXPENSE') {
  return round2(
    db.transactions
      .filter(
        (t) => t.date.startsWith(month) && outsideTotals(t) && t.type === type,
      )
      .reduce((s, t) => s + t.amount, 0),
  )
}

function totals(month: string) {
  const items = inMonth(month)
  const income = round2(
    items.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0),
  )
  const expense = round2(
    items.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0),
  )
  return { income, expense, result: round2(income - expense) }
}

function shares(
  month: string,
  type: 'INCOME' | 'EXPENSE',
): Array<CategoryShare> {
  const items = inMonth(month).filter((t) => t.type === type)
  const total = items.reduce((s, t) => s + t.amount, 0)
  const byCategory = new Map<string, number>()
  for (const t of items)
    byCategory.set(
      t.categoryId!,
      (byCategory.get(t.categoryId!) ?? 0) + t.amount,
    )
  return [...byCategory.entries()]
    .map(([categoryId, value]) => {
      const c = findCategory(categoryId)
      return compact({
        categoryId,
        name: c.name,
        color: c.color,
        icon: c.icon,
        total: round2(value),
        percentage: total ? round1((value / total) * 100) : 0,
      })
    })
    .sort((a, b) => b.total - a.total)
}

function summary(month: string): FinancialSummary {
  const { income, expense, result } = totals(month)
  const balances = (card: boolean) =>
    db.accounts
      .filter(
        (a) =>
          !a.archived &&
          a.type !== 'INVESTMENT' &&
          (a.type === 'CREDIT_CARD') === card,
      )
      .map(balanceOf)
  const sum = (values: Array<number>) =>
    round2(values.reduce((s, v) => s + v, 0))
  const cards = balances(true)
  return {
    month,
    totalBalance: sum([...balances(false), ...cards]),
    accountsBalance: sum(balances(false)),
    cardsBalance: cards.length > 0 ? sum(cards) : null,
    income,
    expense,
    result,
    savingsRate: income ? round1((result / income) * 100) : 0,
    expensesByCategory: shares(month, 'EXPENSE'),
    incomesByCategory: shares(month, 'INCOME'),
    ownMoneyOut: ownMoney(month, 'EXPENSE'),
    ownMoneyIn: ownMoney(month, 'INCOME'),
  }
}

function evolution(until: string, months: number): Array<MonthlyTotal> {
  return Array.from({ length: months }, (_, i) => {
    const month = shiftMonth(until, i - months + 1)
    return { month, ...totals(month) }
  })
}

function spentIn(categoryId: string, month: string) {
  return inMonth(month)
    .filter((t) => t.type === 'EXPENSE' && t.categoryId === categoryId)
    .reduce((s, t) => s + t.amount, 0)
}

function toBudget(b: (typeof db.budgets)[number]): Budget {
  const c = findCategory(b.categoryId)
  const spent = round2(spentIn(b.categoryId, b.month))
  const usedPercentage = b.limitAmount
    ? round1((spent / b.limitAmount) * 100)
    : 0
  return compact({
    ...b,
    categoryName: c.name,
    categoryColor: c.color,
    categoryIcon: c.icon,
    spent,
    remaining: round2(b.limitAmount - spent),
    usedPercentage,
    status:
      usedPercentage > 100
        ? 'EXCEEDED'
        : usedPercentage >= b.alertThreshold
          ? 'WARNING'
          : 'OK',
  })
}

function toGoal(g: StoredGoal): Goal {
  // Meta ligada à carteira: mesma regra do back-end (sem B3 na demonstração, não há proventos).
  if (g.linkedToInvestments && g.status !== 'CANCELLED') {
    g.currentAmount = round2(db.investments.reduce((t, i) => t + i.balance, 0))
    g.status =
      g.currentAmount >= g.targetAmount && !g.passiveIncomeTarget
        ? 'COMPLETED'
        : 'ACTIVE'
  }
  const { contributions: _contributions, ...rest } = g
  const remainingAmount = round2(Math.max(0, g.targetAmount - g.currentAmount))
  let monthsRemaining: number | undefined
  let monthlyAmountNeeded: number | undefined
  if (g.deadline && g.status === 'ACTIVE') {
    const [y, m] = g.deadline.split('-').map(Number)
    const now = new Date()
    monthsRemaining = Math.max(
      0,
      (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()),
    )
    monthlyAmountNeeded = round2(remainingAmount / Math.max(1, monthsRemaining))
  }
  return compact({
    ...rest,
    remainingAmount,
    progressPercentage: round1(
      Math.min(100, (g.currentAmount / g.targetAmount) * 100),
    ),
    monthsRemaining,
    monthlyAmountNeeded,
  })
}

function comparison(month: string): PeriodComparison {
  const previousMonth = shiftMonth(month, -1)
  const cur = totals(month)
  const prev = totals(previousMonth)
  const categories: Array<CategoryComparison> = db.categories
    .filter((c) => c.type === 'EXPENSE')
    .map((c) => {
      const current = round2(spentIn(c.id, month))
      const previous = round2(spentIn(c.id, previousMonth))
      const changePercentage = previous
        ? round1(((current - previous) / previous) * 100)
        : undefined
      const trend: CategoryComparison['trend'] = !previous
        ? 'NEW'
        : Math.abs(changePercentage!) < 5
          ? 'STABLE'
          : current > previous
            ? 'UP'
            : 'DOWN'
      return compact({
        categoryId: c.id,
        name: c.name,
        color: c.color,
        current,
        previous,
        difference: round2(current - previous),
        changePercentage,
        trend,
      })
    })
    .filter((c) => c.current > 0 || c.previous > 0)
  return compact({
    currentMonth: month,
    previousMonth,
    currentIncome: cur.income,
    previousIncome: prev.income,
    currentExpense: cur.expense,
    previousExpense: prev.expense,
    expenseChangePercentage: prev.expense
      ? round1(((cur.expense - prev.expense) / prev.expense) * 100)
      : undefined,
    categories,
  })
}

const brl = (n: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    n,
  )

function recommendations(month: string): Array<Recommendation> {
  const list: Array<Recommendation> = []
  for (const b of db.budgets.filter((x) => x.month === month).map(toBudget)) {
    if (b.status === 'EXCEEDED')
      list.push({
        type: 'BUDGET_EXCEEDED',
        severity: 'CRITICAL',
        title: `Orçamento de ${b.categoryName} estourado`,
        message: `Você gastou ${brl(b.spent)} de um limite de ${brl(b.limitAmount)}.`,
      })
    else if (b.status === 'WARNING')
      list.push({
        type: 'BUDGET_WARNING',
        severity: 'WARNING',
        title: `${b.categoryName} perto do limite`,
        message: `Já foram usados ${Math.round(b.usedPercentage)}% do orçamento.`,
      })
  }
  for (const c of comparison(month).categories) {
    if (c.trend === 'UP' && (c.changePercentage ?? 0) >= 25)
      list.push({
        type: 'SPENDING_INCREASE',
        severity: 'WARNING',
        title: `Gastos com ${c.name} subiram`,
        message: `Aumento de ${Math.round(c.changePercentage!)}% em relação ao mês anterior.`,
      })
  }
  const s = summary(month)
  if (s.savingsRate >= 20)
    list.push({
      type: 'GOOD_SAVINGS',
      severity: 'SUCCESS',
      title: 'Boa taxa de poupança',
      message: `Você guardou ${Math.round(s.savingsRate)}% das receitas neste mês. Continue assim!`,
    })
  return list
}

// ---------- autenticação ----------

let tokenSeq = 0
function issueTokens(): AuthResponse {
  tokenSeq++
  return {
    accessToken: `mock-access-${tokenSeq}`,
    refreshToken: `mock-refresh-${tokenSeq}`,
    tokenType: 'Bearer',
    expiresIn: 900,
    user: { ...db.user },
  }
}

const passwordRule = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/
const emailRule = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// ---------- rotas ----------

interface Ctx {
  params: Record<string, string | undefined>
  body: Record<string, unknown>
  match: RegExpMatchArray
}
type Handler = (ctx: Ctx) => unknown
const routes: Array<[string, RegExp, Handler, { public?: boolean }?]> = []
const route = (
  method: string,
  path: string,
  handler: Handler,
  opts?: { public?: boolean },
) =>
  routes.push([
    method,
    new RegExp(`^${path.replace(/:id/g, '([\\w-]+)')}$`),
    handler,
    opts,
  ])

// Auth
route(
  'post',
  '/auth/register',
  ({ body }) => {
    const errors: Record<string, string> = {}
    const name = String(body.name ?? '').trim()
    const email = String(body.email ?? '').trim()
    const password = String(body.password ?? '')
    if (!name) errors.name = 'não deve estar em branco'
    if (!emailRule.test(email))
      errors.email = 'deve ser um endereço de e-mail bem formado'
    if (!passwordRule.test(password))
      errors.password = 'deve ter de 8 a 72 caracteres, com letras e números'
    validate(errors)
    Object.assign(db.user, { name, email })
    db.password = password
    return issueTokens()
  },
  { public: true },
)

route(
  'post',
  '/auth/login',
  ({ body }) => {
    const errors: Record<string, string> = {}
    if (!String(body.email ?? '').trim())
      errors.email = 'não deve estar em branco'
    if (!String(body.password ?? ''))
      errors.password = 'não deve estar em branco'
    validate(errors)
    // Modo demonstração: aceita qualquer e-mail com senha de 8+ caracteres.
    if (String(body.password).length < 8)
      throw new HttpError(401, 'E-mail ou senha inválidos.')
    db.user.email = String(body.email).trim()
    return issueTokens()
  },
  { public: true },
)

route(
  'post',
  '/auth/refresh',
  ({ body }) => {
    if (!String(body.refreshToken ?? '').startsWith('mock-refresh-'))
      throw new HttpError(401, 'Sessão expirada.')
    return issueTokens()
  },
  { public: true },
)

route('post', '/auth/logout', () => undefined, { public: true })

// Modo demonstração: nenhum e-mail é enviado; a tela de "esqueci minha senha"
// mostra um link com o token abaixo.
export const MOCK_RESET_TOKEN = 'mock-reset-demo'

route(
  'post',
  '/auth/forgot-password',
  ({ body }) => {
    if (!emailRule.test(String(body.email ?? '').trim()))
      validate({ email: 'deve ser um endereço de e-mail bem formado' })
    return undefined
  },
  { public: true },
)

route(
  'post',
  '/auth/reset-password',
  ({ body }) => {
    const password = String(body.newPassword ?? '')
    if (!passwordRule.test(password))
      validate({
        newPassword: 'deve ter de 8 a 72 caracteres, com letras e números',
      })
    if (body.token !== MOCK_RESET_TOKEN)
      throw new HttpError(
        422,
        'Link de redefinição inválido ou expirado. Solicite um novo.',
      )
    db.password = password
    return undefined
  },
  { public: true },
)

// Usuário
route('get', '/users/me', () => db.user)
route('put', '/users/me', ({ body }) => {
  if (!String(body.name ?? '').trim())
    validate({ name: 'não deve estar em branco' })
  Object.assign(
    db.user,
    compact({
      name: String(body.name).trim(),
      currency: body.currency as string | undefined,
      aiAssistantEnabled: body.aiAssistantEnabled as boolean | undefined,
      notificationsEnabled: body.notificationsEnabled as boolean | undefined,
    }),
  )
  db.user.monthlyIncome =
    (body.monthlyIncome as number | null | undefined) ?? undefined
  return compact({ ...db.user })
})
route('put', '/users/me/password', ({ body }) => {
  if (!passwordRule.test(String(body.newPassword ?? '')))
    validate({
      newPassword: 'deve ter de 8 a 72 caracteres, com letras e números',
    })
  if (body.currentPassword !== db.password)
    throw new HttpError(
      422,
      'A senha atual está incorreta. (Demo: use "demo1234" ou a senha do cadastro.)',
    )
  db.password = String(body.newPassword)
  return undefined
})
// Verificação em duas etapas (demonstração): o código "123456" é sempre aceito,
// e o login simulado não pede a segunda etapa.
const MOCK_TOTP_CODE = '123456'
const mockRecoveryCodes = () =>
  Array.from({ length: 10 }, (_, i) => `demo${i}-codigo`.slice(0, 11))
let mockTwoFactorEnabledAt: string | undefined

function requireMockCode(code: unknown) {
  if (code !== MOCK_TOTP_CODE)
    throw new HttpError(422, 'Código inválido. (Demo: use o código 123456.)')
}

route('get', '/users/me/2fa', () => ({
  enabled: db.user.twoFactorEnabled,
  enabledAt: mockTwoFactorEnabledAt,
  recoveryCodesRemaining: db.user.twoFactorEnabled ? 10 : 0,
}))
route('post', '/users/me/2fa/setup', () => ({
  secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  otpauthUri:
    'otpauth://totp/Nummia:demo%40nummia.app?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Nummia',
}))
route('post', '/users/me/2fa/enable', ({ body }) => {
  requireMockCode(body.code)
  db.user.twoFactorEnabled = true
  mockTwoFactorEnabledAt = new Date().toISOString()
  return { recoveryCodes: mockRecoveryCodes() }
})
route('post', '/users/me/2fa/disable', ({ body }) => {
  if (body.password !== db.password)
    throw new HttpError(422, 'Senha incorreta.')
  requireMockCode(body.code)
  db.user.twoFactorEnabled = false
  mockTwoFactorEnabledAt = undefined
  return undefined
})
route('post', '/users/me/2fa/recovery-codes', ({ body }) => {
  requireMockCode(body.code)
  return { recoveryCodes: mockRecoveryCodes() }
})

// Planos (demonstração): mostra o plano Grátis; a assinatura não está disponível.
route('get', '/billing/plan', () => ({
  plan: 'FREE',
  usage: {
    accounts: {
      used: db.accounts.filter((a) => !a.archived).length,
      max: 2,
    },
    goals: {
      used: db.goals.filter((g) => g.status === 'ACTIVE').length,
      max: 2,
    },
    assistantQuestions: { used: 0, max: 10 },
    imports: { used: 0, max: 5 },
  },
  prices: { monthly: 14.9, yearly: 149 },
  freeLimits: { accounts: 2, goals: 2, assistantQuestions: 10, imports: 5 },
  billingEnabled: false,
}))
route('get', '/transactions/export', () => {
  const lines = db.transactions
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) =>
      [
        t.date.split('-').reverse().join('/'),
        t.description.replaceAll(';', ','),
        t.type,
        (t.type === 'EXPENSE' ? -t.amount : t.amount)
          .toFixed(2)
          .replace('.', ','),
      ].join(';'),
    )
  return ['Data;Descrição;Tipo;Valor', ...lines].join('\r\n')
})
route('get', '/transactions/export/xlsx', () => {
  throw new HttpError(
    422,
    'No modo demonstração não dá para baixar a planilha. Crie sua conta para usar.',
  )
})
route('post', '/investments/import/b3', () => {
  throw new HttpError(
    422,
    'No modo demonstração não dá para importar a planilha da B3. Crie sua conta para usar.',
  )
})
route('delete', '/investments/import/b3', () => {
  db.investments = db.investments.filter((i) => i.source !== 'B3')
})
route('post', '/transactions/import/preview', () => {
  throw new HttpError(
    422,
    'No modo demonstração não dá para importar extratos. Crie sua conta para usar.',
  )
})
route('post', '/billing/checkout', () => {
  throw new HttpError(
    422,
    'Assinaturas não estão disponíveis no modo demonstração.',
  )
})

route('delete', '/users/me', ({ body }) => {
  if (body.password !== db.password)
    throw new HttpError(
      422,
      'Senha incorreta. (Demo: use "demo1234" ou a senha do cadastro.)',
    )
  return undefined
})

// Contas
function readAccount(body: Record<string, unknown>): AccountRequest {
  const errors: Record<string, string> = {}
  if (!String(body.name ?? '').trim()) errors.name = 'não deve estar em branco'
  if (!body.type) errors.type = 'não deve ser nulo'
  validate(errors)
  return body as unknown as AccountRequest
}
route('get', '/accounts', ({ params }) =>
  db.accounts
    .filter((a) => params.includeArchived === 'true' || !a.archived)
    .map(toAccount),
)
route('get', '/accounts/:id', ({ match }) => toAccount(findAccount(match[1])))
route('post', '/accounts', ({ body }) => {
  const req = readAccount(body)
  if (
    db.accounts.some(
      (a) => a.name.toLowerCase() === req.name.trim().toLowerCase(),
    )
  )
    throw new HttpError(409, 'Já existe uma conta com esse nome.')
  const account: StoredAccount = compact({
    ...req,
    id: uuid(),
    name: req.name.trim(),
    initialBalance: req.initialBalance ?? 0,
    archived: req.archived ?? false,
  })
  db.accounts.push(account)
  return toAccount(account)
})
route('put', '/accounts/:id', ({ match, body }) => {
  const account = findAccount(match[1])
  const req = readAccount(body)
  // PUT substitui o registro inteiro (campos omitidos ficam vazios).
  Object.keys(account).forEach(
    (k) =>
      k !== 'id' && delete (account as unknown as Record<string, unknown>)[k],
  )
  Object.assign(
    account,
    compact({
      ...req,
      name: req.name.trim(),
      initialBalance: req.initialBalance ?? 0,
      archived: req.archived ?? false,
    }),
  )
  return toAccount(account)
})
// Faturas do cartão (mesma regra do back-end: compras a partir do fechamento vão para a próxima).
function invoicePeriod(month: string, closingDay?: number, dueDay?: number) {
  const dayIn = (ym: string, day: number) => {
    const [y, m] = ym.split('-').map(Number)
    const last = new Date(y, m, 0).getDate()
    return `${ym}-${String(Math.min(day, last)).padStart(2, '0')}`
  }
  if (!closingDay) {
    const [y, m] = month.split('-').map(Number)
    return {
      start: `${month}-01`,
      end: `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`,
      closingDate: undefined,
      dueDate: dueDay ? dayIn(month, dueDay) : undefined,
    }
  }
  const closing = (ym: string) =>
    dayIn(!dueDay || dueDay > closingDay ? ym : shiftMonth(ym, -1), closingDay)
  const closingDate = closing(month)
  return {
    start: closing(shiftMonth(month, -1)),
    end: toISODate(
      new Date(new Date(`${closingDate}T12:00:00`).getTime() - 86400000),
    ),
    closingDate,
    dueDate: dueDay ? dayIn(month, dueDay) : undefined,
  }
}
function currentInvoiceMonth(a: StoredAccount) {
  let month = currentMonth()
  const now = today()
  while (now > invoicePeriod(month, a.closingDay, a.dueDay).end)
    month = shiftMonth(month, 1)
  while (now < invoicePeriod(month, a.closingDay, a.dueDay).start)
    month = shiftMonth(month, -1)
  return month
}
function toInvoice(a: StoredAccount, month: string, detail: boolean): Invoice {
  const p = invoicePeriod(month, a.closingDay, a.dueDay)
  const inPeriod = db.transactions.filter(
    (t) =>
      t.date >= p.start &&
      t.date <= p.end &&
      (t.accountId === a.id || t.destinationAccountId === a.id),
  )
  const total = inPeriod
    .filter((t) => t.accountId === a.id && t.type !== 'TRANSFER')
    .reduce((s, t) => s + (t.type === 'EXPENSE' ? t.amount : -t.amount), 0)
  const now = today()
  return compact({
    month,
    periodStart: p.start,
    periodEnd: p.end,
    closingDate: p.closingDate,
    dueDate: p.dueDate,
    status: now < p.start ? 'FUTURE' : now > p.end ? 'CLOSED' : 'OPEN',
    total: round2(total),
    transactions: detail
      ? inPeriod.sort((x, y) => x.date.localeCompare(y.date)).map(toTransaction)
      : undefined,
  })
}
function findCard(id: string) {
  const a = findAccount(id)
  if (a.type !== 'CREDIT_CARD')
    throw new HttpError(422, 'Faturas existem apenas para cartões de crédito.')
  return a
}
route('get', '/accounts/:id/invoice', ({ match, params }) => {
  const a = findCard(match[1])
  return toInvoice(a, params.month ?? currentInvoiceMonth(a), true)
})
route('get', '/accounts/:id/invoices', ({ match, params }) => {
  const a = findCard(match[1])
  const first = currentInvoiceMonth(a)
  const past = Number(params.past ?? 0)
  return Array.from({ length: Number(params.count ?? 12) + past }, (_, i) =>
    toInvoice(a, shiftMonth(first, i - past), false),
  )
})
route('delete', '/accounts/:id', ({ match }) => {
  const account = findAccount(match[1])
  if (
    db.transactions.some(
      (t) =>
        t.accountId === account.id || t.destinationAccountId === account.id,
    )
  )
    throw new HttpError(
      409,
      'A conta possui movimentações e não pode ser excluída. Arquive-a.',
    )
  db.accounts.splice(db.accounts.indexOf(account), 1)
  return undefined
})

// Categorias
function readCategory(body: Record<string, unknown>): CategoryRequest {
  const errors: Record<string, string> = {}
  if (!String(body.name ?? '').trim()) errors.name = 'não deve estar em branco'
  if (!body.type) errors.type = 'não deve ser nulo'
  validate(errors)
  return body as unknown as CategoryRequest
}
route('get', '/categories', ({ params }) =>
  db.categories.filter(
    (c) => !c.archived && (!params.type || c.type === params.type),
  ),
)
route('get', '/categories/:id', ({ match }) => findCategory(match[1]))
route('post', '/categories', ({ body }) => {
  const req = readCategory(body)
  if (
    db.categories.some(
      (c) =>
        c.type === req.type &&
        c.name.toLowerCase() === req.name.trim().toLowerCase(),
    )
  )
    throw new HttpError(409, 'Já existe uma categoria com esse nome.')
  const category = compact({
    ...req,
    id: uuid(),
    name: req.name.trim(),
    archived: req.archived ?? false,
  })
  db.categories.push(category)
  return category
})
route('put', '/categories/:id', ({ match, body }) => {
  const category = findCategory(match[1])
  const req = readCategory(body)
  Object.keys(category).forEach(
    (k) =>
      k !== 'id' && delete (category as unknown as Record<string, unknown>)[k],
  )
  Object.assign(
    category,
    compact({ ...req, name: req.name.trim(), archived: req.archived ?? false }),
  )
  return category
})
route('delete', '/categories/:id', ({ match }) => {
  const category = findCategory(match[1])
  if (db.transactions.some((t) => t.categoryId === category.id))
    throw new HttpError(
      409,
      'A categoria possui movimentações e não pode ser excluída. Arquive-a.',
    )
  db.categories.splice(db.categories.indexOf(category), 1)
  db.budgets = db.budgets.filter((b) => b.categoryId !== category.id)
  return undefined
})

// Movimentações
function readTransaction(body: Record<string, unknown>): TransactionRequest {
  const raw = body as Partial<TransactionRequest>
  const errors: Record<string, string> = {}
  if (!raw.type) errors.type = 'não deve ser nulo'
  if (!(Number(raw.amount) > 0)) errors.amount = 'deve ser maior que 0'
  if (!String(raw.description ?? '').trim())
    errors.description = 'não deve estar em branco'
  if (!raw.date) errors.date = 'não deve ser nulo'
  if (!raw.accountId) errors.accountId = 'não deve ser nulo'
  validate(errors)
  const req = raw as TransactionRequest
  findAccount(req.accountId)
  if (req.type === 'TRANSFER') {
    if (!req.destinationAccountId)
      validate({ destinationAccountId: 'obrigatório para transferências' })
    if (req.destinationAccountId === req.accountId)
      throw new HttpError(
        422,
        'A conta de destino deve ser diferente da conta de origem.',
      )
    findAccount(req.destinationAccountId!)
  } else {
    if (!req.categoryId)
      validate({ categoryId: 'obrigatório para receitas e despesas' })
    if (findCategory(req.categoryId!).type !== req.type)
      throw new HttpError(
        422,
        'A categoria deve ser do mesmo tipo da movimentação.',
      )
  }
  return req
}
function storeFields(req: TransactionRequest) {
  return compact({
    type: req.type,
    amount: round2(Number(req.amount)),
    description: req.description.trim(),
    date: req.date,
    accountId: req.accountId,
    destinationAccountId:
      req.type === 'TRANSFER' ? req.destinationAccountId : undefined,
    categoryId: req.type === 'TRANSFER' ? undefined : req.categoryId,
    notes: req.notes?.trim() || undefined,
    recurring: Boolean(req.recurring),
    ownMoney: req.type === 'TRANSFER' ? false : req.ownMoney,
  })
}
function findTransaction(id: string) {
  const t = db.transactions.find((x) => x.id === id)
  if (!t) throw new HttpError(404, 'Movimentação não encontrada.')
  return t
}
route('get', '/transactions', ({ params: p }) => {
  const search = p.search?.trim().toLowerCase()
  const filtered = db.transactions
    .filter(
      (t) =>
        (!p.from || t.date >= p.from) &&
        (!p.to || t.date <= p.to) &&
        (!p.type || t.type === p.type) &&
        (!p.accountId ||
          t.accountId === p.accountId ||
          t.destinationAccountId === p.accountId) &&
        (!p.categoryId || t.categoryId === p.categoryId) &&
        (!p.minAmount || t.amount >= Number(p.minAmount)) &&
        (!p.maxAmount || t.amount <= Number(p.maxAmount)) &&
        (!p.recurring || String(t.recurring) === p.recurring) &&
        (p.daily !== 'true' || isDaily(t)) &&
        (!search || t.description.toLowerCase().includes(search)),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
  const page = Number(p.page ?? 0)
  const size = Math.min(100, Math.max(1, Number(p.size ?? 20)))
  const totalPages = Math.ceil(filtered.length / size)
  const result: Page<Transaction> = {
    content: filtered.slice(page * size, page * size + size).map(toTransaction),
    page,
    size,
    totalElements: filtered.length,
    totalPages,
    last: page >= totalPages - 1,
  }
  return result
})
// Na demonstração não há importação de extrato, então não há o que sugerir.
route('get', '/transactions/own-money/suggestions', () => [])
route('get', '/transactions/:id', ({ match }) =>
  toTransaction(findTransaction(match[1])),
)
function addMonths(date: string, months: number) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(y, m - 1 + months + 1, 0).getDate()
  return toISODate(new Date(y, m - 1 + months, Math.min(d, last)))
}
route('post', '/transactions', ({ body }) => {
  const req = readTransaction(body)
  const n = Number(req.installments ?? 1)
  if (n > 1) {
    if (req.type !== 'EXPENSE')
      throw new HttpError(422, 'Só despesas podem ser parceladas.')
    const total = round2(Number(req.amount))
    const part = Math.floor((total / n) * 100) / 100
    const first = round2(total - part * (n - 1))
    const group = uuid()
    const created: Array<StoredTransaction> = []
    for (let i = 1; i <= n; i++) {
      created.push({
        ...storeFields({
          ...req,
          amount: i === 1 ? first : part,
          description: `${req.description.trim()} (${i}/${n})`,
          date: addMonths(req.date, i - 1),
          recurring: false,
        }),
        installmentGroup: group,
        installmentNumber: i,
        installmentTotal: n,
        id: uuid(),
        createdAt: new Date().toISOString(),
      })
    }
    db.transactions.push(...created)
    return toTransaction(created[0])
  }
  const t: StoredTransaction = {
    ...storeFields(req),
    id: uuid(),
    createdAt: new Date().toISOString(),
  }
  db.transactions.push(t)
  return toTransaction(t)
})
route('put', '/transactions/:id', ({ match, body }) => {
  const t = findTransaction(match[1])
  const fields = storeFields(readTransaction(body))
  delete t.destinationAccountId
  delete t.categoryId
  delete t.notes
  Object.assign(t, fields)
  return toTransaction(t)
})
route('delete', '/transactions/:id', ({ match, params }) => {
  const t = findTransaction(match[1])
  const scope = params.scope ?? 'THIS'
  if (!t.installmentGroup || scope === 'THIS') {
    db.transactions.splice(db.transactions.indexOf(t), 1)
    return undefined
  }
  db.transactions = db.transactions.filter(
    (x) =>
      x.installmentGroup !== t.installmentGroup ||
      (scope === 'FUTURE' &&
        (x.installmentNumber ?? 0) < (t.installmentNumber ?? 0)),
  )
  return undefined
})

// Contas a pagar e a receber
function billStatus(b: StoredBill): Bill['status'] {
  if (b.paidAt) return 'PAID'
  return b.dueDate < today() ? 'OVERDUE' : 'PENDING'
}
function toBill(b: StoredBill): Bill {
  const { accountId, categoryId, transactionLinked: _, ...rest } = b
  const account = db.accounts.find((a) => a.id === accountId)
  const category = db.categories.find((c) => c.id === categoryId)
  return compact({
    ...rest,
    status: billStatus(b),
    account: account ? { id: account.id, name: account.name } : undefined,
    category: category
      ? compact({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
        })
      : undefined,
  })
}
function findBill(id: string) {
  const b = db.bills.find((x) => x.id === id)
  if (!b) throw new HttpError(404, 'Conta a pagar não encontrada.')
  return b
}
function readBill(body: Record<string, unknown>) {
  const raw = body as Partial<BillRequest>
  const errors: Record<string, string> = {}
  if (!String(raw.description ?? '').trim())
    errors.description = 'não deve estar em branco'
  if (!(Number(raw.amount) > 0)) errors.amount = 'deve ser maior que 0'
  if (!raw.dueDate) errors.dueDate = 'não deve ser nulo'
  if (!raw.categoryId) errors.categoryId = 'não deve ser nulo'
  validate(errors)
  const req = raw as BillRequest
  if (findCategory(req.categoryId).type !== req.type)
    throw new HttpError(
      422,
      'A categoria informada não corresponde ao tipo da conta.',
    )
  if (req.accountId) findAccount(req.accountId)
  return compact({
    type: req.type,
    description: req.description.trim(),
    amount: round2(Number(req.amount)),
    dueDate: req.dueDate,
    accountId: req.accountId,
    categoryId: req.categoryId,
    notes: req.notes?.trim() || undefined,
    monthly: Boolean(req.monthly),
  })
}
route('get', '/bills', ({ params }) => {
  const month = params.month ?? currentMonth()
  const from = `${month}-01`
  const includeOverdue = params.includeOverdue !== 'false'
  const list = db.bills
    .filter(
      (b) =>
        b.dueDate.startsWith(month) ||
        (includeOverdue && !b.paidAt && b.dueDate < from),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map(toBill)
  const sum = (pred: (b: Bill) => boolean) =>
    round2(list.filter(pred).reduce((s, b) => s + b.amount, 0))
  return {
    bills: list,
    summary: {
      toPay: sum((b) => b.type === 'EXPENSE' && b.status !== 'PAID'),
      toReceive: sum((b) => b.type === 'INCOME' && b.status !== 'PAID'),
      paid: sum((b) => b.type === 'EXPENSE' && b.status === 'PAID'),
      received: sum((b) => b.type === 'INCOME' && b.status === 'PAID'),
      overdue: sum((b) => b.type === 'EXPENSE' && b.status === 'OVERDUE'),
      overdueCount: list.filter(
        (b) => b.type === 'EXPENSE' && b.status === 'OVERDUE',
      ).length,
    },
  }
})
route('post', '/bills', ({ body }) => {
  const b: StoredBill = { ...readBill(body), id: uuid() }
  db.bills.push(b)
  return toBill(b)
})
route('put', '/bills/:id', ({ match, body }) => {
  const b = findBill(match[1])
  if (b.paidAt)
    throw new HttpError(422, 'Desfaça o pagamento antes de editar esta conta.')
  delete b.accountId
  delete b.notes
  Object.assign(b, readBill(body))
  return toBill(b)
})
route('delete', '/bills/:id', ({ match }) => {
  db.bills.splice(db.bills.indexOf(findBill(match[1])), 1)
  return undefined
})
/** No modo demonstração, só as de mesmo valor. */
function billMatches(b: StoredBill): Array<BillMatch> {
  const near = (date: string) =>
    (Date.parse(date) - Date.parse(b.dueDate)) / 86_400_000
  return db.transactions
    .filter(
      (t) =>
        t.type === b.type &&
        t.amount === b.amount &&
        t.date <= today() &&
        near(t.date) >= -10 &&
        near(t.date) <= 20 &&
        !db.bills.some((x) => x.transactionId === t.id),
    )
    .slice(0, 3)
    .map((t) => ({
      id: t.id,
      description: t.description,
      amount: t.amount,
      date: t.date,
      account: { id: t.accountId, name: findAccount(t.accountId).name },
      likely: t.description.toLowerCase() === b.description.toLowerCase(),
    }))
}
route('get', '/bills/:id/matches', ({ match }) => {
  const b = findBill(match[1])
  return b.paidAt ? [] : billMatches(b)
})
route('post', '/bills/:id/pay', ({ match, body }) => {
  const b = findBill(match[1])
  if (b.paidAt) throw new HttpError(422, 'Esta conta já foi paga.')
  const req = body as Partial<PayBillRequest>
  if (!req.accountId) validate({ accountId: 'não deve ser nulo' })
  findAccount(req.accountId!)
  const existing = db.transactions.find((x) => x.id === req.transactionId)
  const date = existing?.date ?? req.date ?? today()
  const t: StoredTransaction = existing ?? {
    ...storeFields({
      type: b.type,
      amount: Number(req.amount ?? b.amount),
      description: b.description,
      date,
      accountId: req.accountId!,
      categoryId: b.categoryId,
      notes: b.notes,
      recurring: false,
    }),
    id: uuid(),
    createdAt: new Date().toISOString(),
  }
  if (!existing) db.transactions.push(t)
  Object.assign(b, {
    paidAt: date,
    transactionId: t.id,
    transactionLinked: !!existing,
    accountId: t.accountId,
  })
  if (b.monthly) {
    const due = addMonths(b.dueDate, 1)
    if (
      !db.bills.some(
        (x) => x.description === b.description && x.dueDate === due,
      )
    )
      db.bills.push({
        ...b,
        id: uuid(),
        dueDate: due,
        paidAt: undefined,
        transactionId: undefined,
        transactionLinked: undefined,
      })
  }
  return toBill(b)
})
route('post', '/bills/:id/unpay', ({ match }) => {
  const b = findBill(match[1])
  if (!b.paidAt) throw new HttpError(422, 'Esta conta ainda não foi paga.')
  if (!b.transactionLinked)
    db.transactions = db.transactions.filter((t) => t.id !== b.transactionId)
  delete b.paidAt
  delete b.transactionLinked
  delete b.transactionId
  return toBill(b)
})

// Conta família (no modo demonstração, só a visão de quem ainda não usa)
route('get', '/household', () => {
  const owner = {
    id: db.user.id,
    name: db.user.name,
    email: db.user.email,
    owner: true,
  }
  return {
    role: 'NONE',
    owner,
    people: [owner],
    invites: [],
    maxMembers: 2,
    premium: false,
  }
})
route('post', '/household/invites', () => {
  throw new HttpError(
    422,
    'No modo demonstração não dá para convidar pessoas. Crie sua conta para usar a conta família.',
  )
})

// Pesquisa de uso: no modo demonstração não é mostrada
route('get', '/survey/usage', () => ({ pending: false }))
route('post', '/survey/usage', () => undefined)
route('post', '/survey/usage/dismiss', () => undefined)

// WhatsApp: no modo demonstração não há número para conectar
route('get', '/whatsapp', () => ({
  available: false,
  connected: false,
  repliesAvailable: false,
}))

// Orçamentos
function readBudget(body: Record<string, unknown>): BudgetRequest {
  const req = body as unknown as BudgetRequest
  const errors: Record<string, string> = {}
  if (!req.categoryId) errors.categoryId = 'não deve ser nulo'
  if (!req.month) errors.month = 'não deve ser nulo'
  if (!(Number(req.limitAmount) > 0))
    errors.limitAmount = 'deve ser maior que 0'
  validate(errors)
  if (findCategory(req.categoryId).type !== 'EXPENSE')
    throw new HttpError(
      422,
      'Orçamentos só podem ser criados para categorias de despesa.',
    )
  return req
}
function findBudget(id: string) {
  const b = db.budgets.find((x) => x.id === id)
  if (!b) throw new HttpError(404, 'Orçamento não encontrado.')
  return b
}
route('get', '/budgets', ({ params }) =>
  db.budgets
    .filter((b) => b.month === (params.month ?? currentMonth()))
    .map(toBudget),
)
route('get', '/budgets/:id', ({ match }) => toBudget(findBudget(match[1])))
route('post', '/budgets', ({ body }) => {
  const req = readBudget(body)
  if (
    db.budgets.some(
      (b) => b.categoryId === req.categoryId && b.month === req.month,
    )
  )
    throw new HttpError(
      409,
      'Já existe um orçamento para essa categoria neste mês.',
    )
  const budget = {
    id: uuid(),
    categoryId: req.categoryId,
    month: req.month,
    limitAmount: round2(Number(req.limitAmount)),
    alertThreshold: req.alertThreshold ?? 80,
  }
  db.budgets.push(budget)
  return toBudget(budget)
})
route('put', '/budgets/:id', ({ match, body }) => {
  const budget = findBudget(match[1])
  const req = readBudget(body)
  Object.assign(budget, {
    categoryId: req.categoryId,
    month: req.month,
    limitAmount: round2(Number(req.limitAmount)),
    alertThreshold: req.alertThreshold ?? 80,
  })
  return toBudget(budget)
})
route('delete', '/budgets/:id', ({ match }) => {
  db.budgets.splice(db.budgets.indexOf(findBudget(match[1])), 1)
  return undefined
})
route('post', '/budgets/copy', ({ body }) => {
  const from = String(body.from)
  const to = String(body.to)
  for (const b of db.budgets.filter((x) => x.month === from)) {
    if (
      !db.budgets.some((x) => x.month === to && x.categoryId === b.categoryId)
    )
      db.budgets.push({ ...b, id: uuid(), month: to })
  }
  return db.budgets.filter((b) => b.month === to).map(toBudget)
})

// Metas
function findGoal(id: string) {
  const g = db.goals.find((x) => x.id === id)
  if (!g) throw new HttpError(404, 'Meta não encontrada.')
  return g
}
/** Aporte automático: mesma regra do back-end (dia deste mês se ainda não passou). */
function applyAuto(goal: StoredGoal, req: GoalRequest) {
  const amount = Number(req.autoAmount ?? 0)
  if (!(amount > 0) || goal.status !== 'ACTIVE' || goal.linkedToInvestments) {
    delete goal.autoAmount
    delete goal.autoDay
    delete goal.nextAutoDate
    return
  }
  const day = Number(req.autoDay ?? new Date().getDate())
  const same = goal.nextAutoDate && goal.autoDay === day
  goal.autoAmount = round2(amount)
  goal.autoDay = day
  if (!same) {
    const at = (ym: string) => {
      const [y, m] = ym.split('-').map(Number)
      const d = Math.min(day, new Date(y, m, 0).getDate())
      return `${ym}-${String(d).padStart(2, '0')}`
    }
    const thisMonth = at(currentMonth())
    goal.nextAutoDate =
      thisMonth < today() ? at(shiftMonth(currentMonth(), 1)) : thisMonth
  }
}
function applyLink(goal: StoredGoal, req: GoalRequest) {
  goal.linkedToInvestments = !!req.linkedToInvestments
  goal.passiveIncomeTarget = req.linkedToInvestments
    ? req.passiveIncomeTarget
    : undefined
}
function readGoal(
  body: Record<string, unknown>,
  creating: boolean,
): GoalRequest {
  const req = body as unknown as GoalRequest
  const errors: Record<string, string> = {}
  if (!String((body as Partial<GoalRequest>).name ?? '').trim())
    errors.name = 'não deve estar em branco'
  if (!(Number(req.targetAmount) > 0))
    errors.targetAmount = 'deve ser maior que 0'
  if (creating && req.deadline && req.deadline < today())
    errors.deadline = 'não pode estar no passado'
  validate(errors)
  return req
}
route('get', '/goals', ({ params }) =>
  db.goals
    .map(toGoal)
    .filter((g) => !params.status || g.status === params.status),
)
route('get', '/goals/:id', ({ match }) => toGoal(findGoal(match[1])))
route('post', '/goals', ({ body }) => {
  const req = readGoal(body, true)
  const initial = round2(Number(req.initialAmount ?? 0))
  const goal: StoredGoal = compact({
    id: uuid(),
    name: req.name.trim(),
    description: req.description?.trim() || undefined,
    targetAmount: round2(Number(req.targetAmount)),
    currentAmount: initial,
    deadline: req.deadline,
    status: initial >= Number(req.targetAmount) ? 'COMPLETED' : 'ACTIVE',
    icon: req.icon,
    color: req.color,
    contributions:
      initial > 0
        ? [
            {
              id: uuid(),
              amount: initial,
              date: today(),
              note: 'Valor inicial',
            },
          ]
        : [],
  })
  applyLink(goal, req)
  applyAuto(goal, req)
  db.goals.push(goal)
  return toGoal(goal)
})
route('put', '/goals/:id', ({ match, body }) => {
  const goal = findGoal(match[1])
  const req = readGoal(body, false)
  goal.name = req.name.trim()
  goal.description = req.description?.trim() || undefined
  goal.targetAmount = round2(Number(req.targetAmount))
  goal.deadline = req.deadline
  goal.icon = req.icon
  goal.color = req.color
  goal.status =
    req.status ??
    (goal.currentAmount >= goal.targetAmount ? 'COMPLETED' : 'ACTIVE')
  applyLink(goal, req)
  applyAuto(goal, req)
  return toGoal(goal)
})
route('delete', '/goals/:id', ({ match }) => {
  db.goals.splice(db.goals.indexOf(findGoal(match[1])), 1)
  return undefined
})
route('post', '/goals/:id/contributions', ({ match, body }) => {
  const goal = findGoal(match[1])
  const amount = round2(Number(body.amount))
  if (!amount) validate({ amount: 'não deve ser zero' })
  if (goal.status === 'CANCELLED')
    throw new HttpError(422, 'Não é possível movimentar uma meta cancelada.')
  if (goal.currentAmount + amount < 0)
    throw new HttpError(422, 'O resgate é maior que o saldo guardado na meta.')
  goal.currentAmount = round2(goal.currentAmount + amount)
  goal.contributions.push(
    compact({
      id: uuid(),
      amount,
      date: (body.date as string | undefined) ?? today(),
      note: body.note as string | undefined,
    }),
  )
  goal.status = goal.currentAmount >= goal.targetAmount ? 'COMPLETED' : 'ACTIVE'
  if (goal.status === 'COMPLETED')
    db.notifications.unshift({
      id: uuid(),
      type: 'GOAL_COMPLETED',
      severity: 'SUCCESS',
      title: `Meta "${goal.name}" concluída!`,
      message: 'Parabéns, você atingiu o valor da meta.',
      read: false,
      createdAt: new Date().toISOString(),
    })
  return toGoal(goal)
})
route('get', '/goals/:id/contributions', ({ match }) =>
  [...findGoal(match[1]).contributions].reverse(),
)

// Diário de aportes
route('get', '/contribution-plans', () => db.contributionPlans)
route('put', '/contribution-plans/:month', ({ match, body }) => {
  const plan = {
    ...(body as unknown as ContributionPlanRequest),
    month: match[1],
  }
  db.contributionPlans = [
    ...db.contributionPlans.filter((p) => p.month !== plan.month),
    plan,
  ].sort((a, b) => a.month.localeCompare(b.month))
  return plan
})

// Dashboard e análises
route('get', '/dashboard', ({ params }) => {
  const month = params.month ?? currentMonth()
  return {
    summary: summary(month),
    monthlyEvolution: evolution(month, 6),
    accounts: db.accounts.filter((a) => !a.archived).map(toAccount),
    budgets: db.budgets.filter((b) => b.month === month).map(toBudget),
    goals: db.goals.filter((g) => g.status === 'ACTIVE').map(toGoal),
    recentTransactions: db.transactions
      .filter(
        (t) => t.date.startsWith(month) && t.date <= today() && isDaily(t),
      )
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.createdAt.localeCompare(a.createdAt),
      )
      .slice(0, 5)
      .map(toTransaction),
    unreadNotifications: db.notifications.filter((n) => !n.read).length,
  }
})
// ---------- investimentos e Open Finance (simulado) ----------

/** Cotações fictícias, só do modo demonstração. */
const DEMO_CRYPTO_PRICES: Record<string, number | undefined> = {
  BTC: 400_000,
  ETH: 15_000,
}

function toInvestment(req: InvestmentRequest, base: Partial<Investment>) {
  const errors: Record<string, string> = {}
  if (!req.name || !String(req.name).trim())
    errors.name = 'não pode ficar em branco'
  if (req.balance !== undefined && !(Number(req.balance) >= 0))
    errors.balance = 'deve ser maior ou igual a 0'
  if (req.quantity !== undefined && !(Number(req.quantity) > 0))
    errors.quantity = 'deve ser maior que 0'
  validate(errors)
  const price =
    req.type === 'CRYPTO' && req.quantity
      ? DEMO_CRYPTO_PRICES[req.code?.trim().toUpperCase() ?? '']
      : undefined
  if (price === undefined && req.balance === undefined)
    throw new HttpError(
      422,
      req.quantity
        ? 'Não encontramos a cotação dessa moeda agora. Confira o código (ex.: BTC) ou informe o saldo em reais.'
        : 'Informe o saldo atual.',
    )
  const balance = round2(
    price === undefined ? Number(req.balance) : price * Number(req.quantity),
  )
  const invested =
    req.investedAmount === undefined
      ? undefined
      : round2(Number(req.investedAmount))
  return compact({
    ...base,
    source: base.source ?? 'MANUAL',
    name: String(req.name).trim(),
    type: req.type,
    subtype: req.subtype,
    institution: req.institution,
    code: req.code,
    balance,
    quantity: req.quantity,
    investedAmount: invested,
    profit: invested === undefined ? undefined : round2(balance - invested),
    annualRate: req.annualRate,
    rateType: req.rateType,
    dueDate: req.dueDate,
    note: req.note,
    updatedAt: new Date().toISOString(),
  }) as Investment
}

function findManualInvestment(id: string) {
  const i = db.investments.find((x) => x.id === id)
  if (!i) throw new HttpError(404, 'Investimento não encontrado(a).')
  if (i.source !== 'MANUAL')
    throw new HttpError(
      422,
      'Este investimento vem do Open Finance e é atualizado pela instituição.',
    )
  return i
}

route('get', '/investments', () =>
  [...db.investments].sort((a, b) => b.balance - a.balance),
)
route('get', '/investments/summary', (): InvestmentSummary => {
  const all = db.investments
  const total = all.reduce((s, i) => s + i.balance, 0)
  const withInvested = all.filter((i) => i.investedAmount !== undefined)
  const invested = withInvested.reduce((s, i) => s + (i.investedAmount ?? 0), 0)
  const profit = withInvested.reduce((s, i) => s + i.balance, 0) - invested
  const byType = new Map<InvestmentType, { balance: number; count: number }>()
  for (const i of all) {
    const t = byType.get(i.type) ?? { balance: 0, count: 0 }
    t.balance += i.balance
    t.count++
    byType.set(i.type, t)
  }
  return compact({
    totalBalance: round2(total),
    totalInvested: round2(invested),
    profit: round2(profit),
    profitPercent: invested > 0 ? round2((profit * 100) / invested) : undefined,
    count: all.length,
    byType: [...byType.entries()]
      .map(([type, v]) => ({
        type,
        balance: round2(v.balance),
        percent: total > 0 ? round2((v.balance * 100) / total) : 0,
        count: v.count,
      }))
      .sort((a, b) => b.balance - a.balance),
  })
})
route('get', '/investments/income', (): InvestmentIncome => ({
  last12Months: 0,
  months: [],
  assets: [],
  forecast: [],
}))
/** O mês de `back` meses atrás, em "AAAA-MM". */
const monthsAgo = (back: number) => {
  const now = new Date()
  return toISODate(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(
    0,
    7,
  )
}
const mockFund = (): FundData => ({
  name: 'Fundo de exemplo, com números fictícios',
  segment: 'Logística',
  management: 'Ativa',
  administrator: 'Administradora de Exemplo',
  startDate: '2015-03-02',
  referenceDate: `${monthsAgo(1)}-28`,
  netAssets: 1_250_000_000,
  units: 12_500_000,
  unitValue: 100,
  holders: 84_210,
  unitValueHistory: [97.2, 97.9, 98.1, 97.6, 98.4, 99, 98.8, 99.3, 99.1, 99.6]
    .concat(99.8, 100)
    .map((value, i) => ({ month: monthsAgo(12 - i), value })),
  composition: [
    { kind: 'PROPERTIES', percent: 82.4 },
    { kind: 'CREDIT', percent: 9.1 },
    { kind: 'CASH', percent: 5.3 },
    { kind: 'FUNDS', percent: 3.2 },
  ],
  properties: {
    referenceDate: `${monthsAgo(3)}-28`,
    count: 9,
    vacancy: 4.2,
    largest: [
      { name: 'Galpão Exemplo Extrema', revenuePercent: 24.5 },
      { name: 'Galpão Exemplo Cajamar', revenuePercent: 18.1 },
      { name: 'Centro Logístico Exemplo Betim', revenuePercent: 12.7 },
    ],
  },
  cnpj: '00.000.000/0000-00',
  investors: 'INVESTIDORES EM GERAL',
  term: 'Indeterminado',
  administrationFee12: 0.9,
  lastIncome: { month: monthsAgo(1), value: 0.72 },
})
const mockCompany = (): CompanyData => ({
  name: 'Empresa de exemplo, com números fictícios',
  sector: 'Energia Elétrica',
  referenceDate: `${monthsAgo(3)}-28`,
  netIncome12: 1_800_000_000,
  revenue12: 12_000_000_000,
  equity: 9_000_000_000,
  returnOnEquity: 20,
  netMargin: 15,
  earningsPerShare: 1.2,
  bookValuePerShare: 6,
  sharesPerUnit: 1,
})
route('get', '/investments/:id/details', ({ match }) => {
  const i = db.investments.find((x) => x.id === match[1])
  if (!i) throw new HttpError(404, 'Investimento não encontrado(a).')
  const price = i.quantity ? round2(i.balance / i.quantity) : undefined
  const fund = i.code?.endsWith('11') ? mockFund() : undefined
  const company = i.code && !fund ? mockCompany() : undefined
  const value = fund?.unitValue ?? company?.bookValuePerShare
  const payments = fund
    ? Array.from({ length: 12 }, (_, n) => ({
        date: `${monthsAgo(n + 1)}-15`,
        kind: 'rendimento',
        perUnit: 0.72,
        amount: round2(0.72 * (i.quantity ?? 0)),
      }))
    : []
  return compact({
    investment: i,
    ticker: i.code,
    price,
    priceToBook: price && value ? round2(price / value) : undefined,
    priceToEarnings:
      price && company?.earningsPerShare
        ? round2(price / company.earningsPerShare)
        : undefined,
    dividendYield:
      fund && price
        ? { percent: round2((0.72 * 1200) / price), source: 'MOVEMENTS' }
        : undefined,
    eventAfterReport: false,
    dataPending: false,
    quote:
      i.code && price
        ? { price, at: new Date(Date.now() - 1_800_000).toISOString() }
        : undefined,
    fund,
    company,
    payments,
    receivedLast12Months: fund
      ? round2(payments.reduce((t, p) => t + p.amount, 0))
      : undefined,
  })
})
// Manchetes fictícias, marcadas como exemplo: nada de notícia inventada em nome de um veículo.
const mockNews = (
  [
    ['FII', 'Fundos imobiliários: como ler o relatório mensal'],
    ['TREASURY', 'Tesouro Direto: o que muda entre Selic, prefixado e IPCA+'],
    ['RATES', 'Copom: o que a decisão da Selic muda nos investimentos'],
    ['STOCKS', 'Dividendos: o que é a data com e a data ex'],
    ['FIXED_INCOME', 'CDB, LCI e LCA: quando o imposto faz diferença'],
  ] as const
).map(([topic, title], i) => ({
  id: uuid(),
  topic,
  title: `Exemplo: ${title}`,
  source: 'Veículo de exemplo',
  url: 'https://nummia.app.br/blog',
  publishedAt: new Date(Date.now() - (i * 5 + 1) * 3_600_000).toISOString(),
  cited: [] as Array<string>,
}))
const mockChannels = ['Canal de exemplo', 'Outro canal de exemplo'].map(
  (name, i) => ({ id: `EXEMPLO_${i + 1}`, name, hidden: false }),
)
route('get', '/investments/news/videos', () => ({
  available: true,
  channels: mockChannels,
  videos: [],
}))
route('put', '/investments/news/videos/hidden', ({ body }) => {
  const hidden = body.channels as Array<string>
  for (const c of mockChannels) c.hidden = hidden.includes(c.id)
  return { channels: hidden }
})
let mockNewsAlerts = false
route('get', '/investments/news', ({ params }) => {
  const content = mockNews.filter(
    (n) =>
      (!params.topic || n.topic === params.topic) &&
      (String(params.mine) !== 'true' || db.investments.length > 0),
  )
  return {
    content,
    page: 0,
    size: 20,
    totalElements: content.length,
    totalPages: 1,
    last: true,
  }
})
route('get', '/investments/news/alerts', () => ({ enabled: mockNewsAlerts }))
route('put', '/investments/news/alerts', ({ body }) => {
  mockNewsAlerts = body.enabled === true
  return { enabled: mockNewsAlerts }
})
route('post', '/investments', ({ body }) => {
  const i = toInvestment(body as unknown as InvestmentRequest, { id: uuid() })
  db.investments.push(i)
  return i
})
route('put', '/investments/:id', ({ match, body }) => {
  const current = findManualInvestment(match[1])
  const updated = toInvestment(body as unknown as InvestmentRequest, {
    id: current.id,
  })
  db.investments.splice(db.investments.indexOf(current), 1, updated)
  return updated
})
route('delete', '/investments/:id', ({ match }) => {
  db.investments.splice(
    db.investments.indexOf(findManualInvestment(match[1])),
    1,
  )
})

function findConnection(id: string) {
  const c = db.openFinanceConnections.find((x) => x.id === id)
  if (!c) throw new HttpError(404, 'Conexão não encontrado(a).')
  return c
}

route('get', '/open-finance/status', () => ({
  enabled: true,
  includeSandbox: true,
  canConnect: true,
}))
route('get', '/open-finance/connections', () => db.openFinanceConnections)
// Extrato automático é só da conta de uso pessoal: fora da demonstração.
route('get', '/open-finance/feeds', () => [])
route('post', '/open-finance/connect-token', ({ body }) => {
  const id = body.connectionId as string | undefined
  return compact({
    accessToken: 'demo-connect-token',
    updateItemId: id ? `demo-item-${findConnection(id).id}` : undefined,
    includeSandbox: true,
  })
})
route('post', '/open-finance/connections', () => {
  // Simula uma corretora com alguns investimentos.
  const id = uuid()
  const now = new Date().toISOString()
  const imported: Array<Investment> = [
    {
      id: uuid(),
      source: 'OPEN_FINANCE',
      connectionId: id,
      name: 'Fundo Multimercado Demo',
      type: 'MUTUAL_FUND',
      subtype: 'MULTIMARKET_FUND',
      institution: 'Corretora Demonstração',
      balance: 5230.4,
      investedAmount: 5000,
      profit: 230.4,
      updatedAt: now,
    },
    {
      id: uuid(),
      source: 'OPEN_FINANCE',
      connectionId: id,
      name: 'ITSA4',
      code: 'ITSA4',
      type: 'EQUITY',
      subtype: 'STOCK',
      sector: 'Emp. Adm. Part. - Sem Setor Principal',
      institution: 'Corretora Demonstração',
      balance: 2140,
      investedAmount: 2380,
      profit: -240,
      quantity: 200,
      updatedAt: now,
    },
    {
      id: uuid(),
      source: 'OPEN_FINANCE',
      connectionId: id,
      name: 'DEMO11',
      code: 'DEMO11',
      fundType: 'PAPER',
      type: 'EQUITY',
      subtype: 'REAL_ESTATE_FUND',
      institution: 'Corretora Demonstração',
      balance: 3100,
      quantity: 31,
      updatedAt: now,
    },
    {
      id: uuid(),
      source: 'OPEN_FINANCE',
      connectionId: id,
      name: 'LCI 95% CDI',
      type: 'FIXED_INCOME',
      subtype: 'LCI',
      institution: 'Corretora Demonstração',
      balance: 10480.12,
      investedAmount: 10000,
      profit: 480.12,
      annualRate: 95,
      rateType: 'CDI',
      dueDate: toISODate(new Date(new Date().getFullYear() + 2, 0, 15)),
      updatedAt: now,
    },
  ]
  db.investments.push(...imported)
  const connection = {
    id,
    institution: 'Corretora Demonstração',
    primaryColor: '#0f766e',
    status: 'UPDATED',
    lastSyncedAt: now,
    investments: imported.length,
  }
  db.openFinanceConnections.push(connection)
  return connection
})
route('post', '/open-finance/connections/:id/sync', ({ match }) => {
  const c = findConnection(match[1])
  c.status = 'UPDATED'
  c.lastSyncedAt = new Date().toISOString()
  return c
})
route('delete', '/open-finance/connections/:id', ({ match }) => {
  const c = findConnection(match[1])
  db.investments = db.investments.filter((i) => i.connectionId !== c.id)
  db.openFinanceConnections.splice(db.openFinanceConnections.indexOf(c), 1)
})

route('get', '/analysis/summary', ({ params }) =>
  summary(params.month ?? currentMonth()),
)
route('get', '/analysis/evolution', ({ params }) =>
  evolution(params.until ?? currentMonth(), Number(params.months ?? 6)),
)
route('get', '/analysis/comparison', ({ params }) =>
  comparison(params.month ?? currentMonth()),
)
route('get', '/analysis/recommendations', ({ params }) =>
  recommendations(params.month ?? currentMonth()),
)
route('get', '/analysis/anomalies', ({ params }) => {
  const month = params.month ?? currentMonth()
  const list: Array<Anomaly> = []
  for (const t of inMonth(month).filter((x) => x.type === 'EXPENSE')) {
    const history = db.transactions.filter(
      (x) =>
        x.type === 'EXPENSE' &&
        !x.ownMoney &&
        x.categoryId === t.categoryId &&
        x.id !== t.id,
    )
    const avg =
      history.reduce((s, x) => s + x.amount, 0) / Math.max(1, history.length)
    if (history.length >= 3 && t.amount > avg * 1.6)
      list.push({
        transactionId: t.id,
        description: t.description,
        date: t.date,
        categoryName: findCategory(t.categoryId!).name,
        amount: t.amount,
        categoryAverage: round2(avg),
        reason: `Valor ${Math.round((t.amount / avg - 1) * 100)}% acima da média da categoria.`,
      })
  }
  return list
})
route('get', '/analysis/budget-suggestions', () => {
  const month = currentMonth()
  const list: Array<BudgetSuggestion> = []
  for (const c of db.categories.filter(
    (x) => x.type === 'EXPENSE' && !x.archived,
  )) {
    const avg =
      [1, 2, 3].reduce((s, i) => s + spentIn(c.id, shiftMonth(month, -i)), 0) /
      3
    if (avg <= 0) continue
    const current = db.budgets.find(
      (b) => b.categoryId === c.id && b.month === month,
    )
    list.push(
      compact({
        categoryId: c.id,
        categoryName: c.name,
        averageMonthlySpending: round2(avg),
        suggestedLimit: Math.round((avg * 0.9) / 10) * 10,
        currentLimit: current?.limitAmount,
      }),
    )
  }
  return list
})

// Assistente
const defaultSuggestions = [
  'Qual é o meu saldo?',
  'Onde gastei mais este mês?',
  'Me dê um resumo do mês',
  'Como posso economizar?',
]
function reply(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('imobiliário') || text.includes('fii'))
    return '**Fundo imobiliário do jeito fácil**\n\nÉ uma vaquinha para comprar imóveis: cada pessoa fica com um pedacinho (cota) e recebe parte do aluguel. O preço da cota sobe e desce, então dá para perder dinheiro.'
  if (text.includes('tesouro'))
    return '**Tesouro Direto do jeito fácil**\n\nÉ como emprestar dinheiro para o governo, que devolve depois com juros.'
  if (text.includes('investimento')) {
    const total = db.investments.reduce((t, i) => t + i.balance, 0)
    return `Você tem **${brl(total)}** investidos, em ${db.investments.length} investimentos.`
  }
  const s = summary(currentMonth())
  const top = s.expensesByCategory.at(0)
  if (text.includes('saldo'))
    return `Seu saldo consolidado é de **${brl(s.totalBalance)}**, somando as contas ativas.`
  if (
    text.includes('maior') ||
    text.includes('mais') ||
    text.includes('principal')
  )
    return top
      ? `Sua maior despesa do mês é **${top.name}**, com ${brl(top.total)} (${Math.round(top.percentage)}% dos gastos).\n\nOutras categorias relevantes:\n${s.expensesByCategory
          .slice(1, 4)
          .map((c) => `• ${c.name}: ${brl(c.total)}`)
          .join('\n')}`
      : 'Ainda não encontrei despesas neste mês.'
  if (text.includes('econom') || text.includes('dica')) {
    const recs = recommendations(currentMonth()).filter(
      (r) => r.severity !== 'SUCCESS',
    )
    return recs.length
      ? `Encontrei alguns pontos de atenção:\n${recs.map((r) => `• ${r.title}: ${r.message}`).join('\n')}`
      : 'Seus gastos estão dentro do planejado. Que tal direcionar a sobra do mês para uma das suas metas?'
  }
  if (text.includes('resumo') || text.includes('mês') || text.includes('mes'))
    return `Resumo do mês:\n• Receitas: ${brl(s.income)}\n• Despesas: ${brl(s.expense)}\n• Resultado: ${brl(s.result)}\n• Taxa de poupança: ${Math.round(s.savingsRate)}%`
  return 'Posso ajudar com seu saldo, um resumo do mês, seus principais gastos ou sugestões de economia. O que você quer saber?'
}
route('post', '/assistant/chat', ({ body }) => {
  if (!db.user.aiAssistantEnabled)
    throw new HttpError(
      422,
      'O assistente está desativado nas suas configurações.',
    )
  const message = String(body.message ?? '').trim()
  if (!message) validate({ message: 'não deve estar em branco' })
  const now = new Date().toISOString()
  db.messages.push({
    id: uuid(),
    role: 'USER',
    content: message,
    createdAt: now,
  })
  const response: ChatResponse = {
    messageId: uuid(),
    reply: reply(message),
    source: 'LOCAL',
    suggestions: defaultSuggestions,
    createdAt: now,
  }
  db.messages.push({
    id: response.messageId,
    role: 'ASSISTANT',
    content: response.reply,
    source: 'LOCAL',
    createdAt: now,
  })
  return response
})
route('get', '/assistant/messages', ({ params }) =>
  db.messages.slice(-Number(params.limit ?? 50)),
)
route('delete', '/assistant/messages', () => {
  db.messages = []
  return undefined
})

// Notificações
function findNotification(id: string) {
  const n = db.notifications.find((x) => x.id === id)
  if (!n) throw new HttpError(404, 'Notificação não encontrada.')
  return n
}
route('get', '/notifications', ({ params }) => {
  const list = db.notifications.filter(
    (n) => params.unreadOnly !== 'true' || !n.read,
  )
  const page = Number(params.page ?? 0)
  const size = Number(params.size ?? 20)
  return {
    content: list.slice(page * size, page * size + size),
    page,
    size,
    totalElements: list.length,
    totalPages: Math.ceil(list.length / size),
    last: (page + 1) * size >= list.length,
  }
})
route('get', '/notifications/unread-count', () => ({
  count: db.notifications.filter((n) => !n.read).length,
}))
route('patch', '/notifications/read-all', () => {
  const unread = db.notifications.filter((n) => !n.read)
  unread.forEach((n) => (n.read = true))
  return { updated: unread.length }
})
route('patch', '/notifications/:id/read', ({ match }) => {
  const n = findNotification(match[1])
  n.read = true
  return n
})
route('delete', '/notifications/:id', ({ match }) => {
  db.notifications.splice(
    db.notifications.indexOf(findNotification(match[1])),
    1,
  )
  return undefined
})

// ---------- adapter ----------

function stringParams(params: unknown): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== null && v !== '') out[k] = String(v)
  }
  return out
}

export const mockAdapter: AxiosAdapter = async (
  config: InternalAxiosRequestConfig,
) => {
  await new Promise((r) => setTimeout(r, 150 + Math.random() * 250))
  const method = (config.method ?? 'get').toLowerCase()
  // Aceita URL relativa (com baseURL) ou absoluta (como no /auth/refresh).
  const url = config.url ?? ''
  const full = /^https?:/.test(url) ? url : `${config.baseURL ?? ''}${url}`
  const path = new URL(full, 'http://localhost').pathname.replace(/^\/api/, '')

  const respond = (status: number, data: unknown): AxiosResponse => ({
    status,
    statusText: String(status),
    data,
    headers: new AxiosHeaders(),
    config,
    request: { mock: true },
  })

  try {
    for (const [m, regex, handler, opts] of routes) {
      const match = path.match(regex)
      if (m !== method || !match) continue
      if (!opts?.public) {
        const auth = String(config.headers.Authorization ?? '')
        if (!auth.startsWith('Bearer mock-access-'))
          throw new HttpError(401, 'Token ausente ou expirado.')
      }
      const body =
        typeof config.data === 'string' && config.data
          ? (JSON.parse(config.data) as Record<string, unknown>)
          : {}
      const data = handler({ params: stringParams(config.params), body, match })
      return respond(
        data === undefined
          ? 204
          : method === 'post' &&
              !path.includes('/auth/') &&
              !path.endsWith('/chat') &&
              !path.endsWith('/copy')
            ? 201
            : 200,
        data === undefined ? '' : structuredClone(data),
      )
    }
    throw new HttpError(
      404,
      `Endpoint não encontrado: ${method.toUpperCase()} ${path}`,
    )
  } catch (err) {
    const e =
      err instanceof HttpError
        ? err
        : new HttpError(500, 'Erro inesperado no modo demonstração.')
    const response = respond(
      e.status,
      compact({
        status: e.status,
        title: titles[e.status] ?? 'Erro',
        detail: e.detail,
        errors: e.errors,
      }),
    )
    throw new AxiosError(
      e.detail,
      e.status >= 500
        ? AxiosError.ERR_BAD_RESPONSE
        : AxiosError.ERR_BAD_REQUEST,
      config,
      response.request,
      response,
    )
  }
}
