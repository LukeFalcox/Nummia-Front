/**
 * NUMMIA — tipos da API para o Front-End (React + TypeScript).
 * Fonte: Nummia-Back (docs/frontend/types.ts). Mantenha sincronizado com o back-end.
 *
 * Convenções da API:
 * - IDs são UUID (string).
 * - Valores monetários são number com 2 casas (ex.: 1250.5 => R$ 1.250,50). Formate no Front.
 * - Datas: "yyyy-MM-dd" (LocalDate); meses: "yyyy-MM"; instantes: ISO-8601 UTC.
 * - Percentuais vêm de 0 a 100.
 * - Campos nulos NÃO são enviados no JSON (por isso aparecem como opcionais "?").
 */

export type UUID = string
/** Pessoa da conta família (id) ou "SHARED", para o que é da casa. */
export type PersonParam = string
/** "2026-11-27" */
export type ISODate = string
/** "2026-11" */
export type YearMonth = string
/** "2026-11-27T13:45:57.387Z" */
export type ISODateTime = string

// ---------- Erros (RFC 7807 ProblemDetail) ----------

export interface ApiError {
  status: number
  title: string
  detail: string
  instance?: string
  /** Erros por campo em validações (HTTP 400). */
  errors?: Record<string, string>
}

export interface Page<T> {
  content: Array<T>
  page: number
  size: number
  totalElements: number
  totalPages: number
  last: boolean
}

// ---------- Autenticação / Usuário ----------

export interface RegisterRequest {
  name: string
  email: string
  /** 8 a 72 caracteres, com letras e números. */
  password: string
  /** Opcional: origem do cadastro (UTM do primeiro acesso e domínio de referência). */
  source?: SignupSource
}

export interface SignupSource {
  source?: string
  medium?: string
  campaign?: string
  content?: string
  referrer?: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ResetPasswordRequest {
  /** Token recebido no link do e-mail (uso único). */
  token: string
  /** 8 a 72 caracteres, com letras e números. */
  newPassword: string
}

export interface User {
  id: UUID
  name: string
  email: string
  role: 'USER' | 'ADMIN'
  currency: string
  monthlyIncome?: number
  aiAssistantEnabled: boolean
  notificationsEnabled: boolean
  /** Verificação em duas etapas (app autenticador) ativada. */
  twoFactorEnabled: boolean
  createdAt: ISODateTime
}

/** Login de conta com 2FA: senha correta, falta o código do app autenticador. */
export interface TwoFactorChallengeResponse {
  twoFactorRequired: true
  /** Enviar junto com o código em POST /auth/login/2fa. */
  challengeToken: string
  /** Segundos até o desafio expirar. */
  expiresIn: number
}

export interface TwoFactorStatus {
  enabled: boolean
  enabledAt?: ISODateTime
  recoveryCodesRemaining: number
}

export interface TwoFactorSetup {
  /** Segredo em Base32, para digitar manualmente no app. */
  secret: string
  /** URI otpauth:// para o QR code. */
  otpauthUri: string
}

export interface RecoveryCodes {
  /** Mostrados uma única vez. */
  recoveryCodes: Array<string>
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  /** Validade do accessToken em segundos (padrão 900 = 15 min). */
  expiresIn: number
  user: User
}

export interface UpdateProfileRequest {
  name: string
  currency?: string
  monthlyIncome?: number | null
  aiAssistantEnabled?: boolean
  notificationsEnabled?: boolean
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

// ---------- Contas ----------

export type AccountType =
  'CHECKING' | 'SAVINGS' | 'WALLET' | 'CREDIT_CARD' | 'INVESTMENT' | 'OTHER'

export interface AccountRequest {
  name: string
  type: AccountType
  institution?: string
  initialBalance?: number
  creditLimit?: number
  /** "#RRGGBB" */
  color?: string
  archived?: boolean
  /** Cartão: dia do fechamento da fatura (1 a 31). */
  closingDay?: number
  /** Cartão: dia do vencimento da fatura (1 a 31). */
  dueDay?: number
  /** De quem é: id da pessoa ou SHARED (da casa). Ausente: quem lança; ao editar, não muda. */
  person?: PersonParam
}

export interface Account {
  id: UUID
  name: string
  type: AccountType
  institution?: string
  initialBalance: number
  /** Saldo atual calculado pelo Back-End (saldo inicial + movimentações até hoje). */
  currentBalance: number
  creditLimit?: number
  color?: string
  archived: boolean
  closingDay?: number
  dueDay?: number
  /** Só em cartões de crédito. */
  card?: CardSummary
  /** De quem é, na conta família. Ausente = da casa. */
  personId?: UUID
}

// ---------- Faturas do cartão ----------

/** Situação do cartão hoje. Pagamentos quitam primeiro as faturas já fechadas. */
export interface CardSummary {
  /** Fatura que ainda recebe compras, menos o que já foi pago adiantado. */
  openInvoice: number
  openDueDate?: ISODate
  /** O que falta pagar das faturas já fechadas. */
  closedInvoice: number
  closedDueDate?: ISODate
  /** Faturas em aberto e parcelas futuras: tudo o que ocupa o limite. */
  committed: number
  /** Ausente quando o cartão não tem limite cadastrado. */
  availableLimit?: number
}

export type InvoiceStatus = 'FUTURE' | 'OPEN' | 'CLOSED'

export interface Invoice {
  /** Mês do vencimento. */
  month: YearMonth
  periodStart: ISODate
  periodEnd: ISODate
  closingDate?: ISODate
  dueDate?: ISODate
  status: InvoiceStatus
  /** Despesas menos estornos do período (pagamentos não entram). */
  total: number
  /** Só no detalhe de uma fatura. */
  transactions?: Array<Transaction>
}

export type DeleteScope = 'THIS' | 'FUTURE' | 'ALL'

// ---------- Categorias ----------

export type CategoryType = 'INCOME' | 'EXPENSE'

export interface CategoryRequest {
  name: string
  type: CategoryType
  color?: string
  /** Nome do ícone do Lucide (ex.: "utensils"). */
  icon?: string
  archived?: boolean
}

export interface Category {
  id: UUID
  name: string
  type: CategoryType
  color?: string
  icon?: string
  archived: boolean
}

// ---------- Movimentações ----------

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER'

export interface TransactionRequest {
  type: TransactionType
  /** Sempre positivo; o sentido vem do type. */
  amount: number
  description: string
  date: ISODate
  accountId: UUID
  /** Obrigatório apenas para TRANSFER. */
  destinationAccountId?: UUID
  /** Obrigatório para INCOME/EXPENSE (categoria do mesmo tipo). */
  categoryId?: UUID
  notes?: string
  recurring?: boolean
  /** Só na criação de despesas: divide o valor total em parcelas mensais (2 a 48). */
  installments?: number
  /** De quem é: id da pessoa ou SHARED (da casa). Ausente: quem lança; ao editar, não muda. */
  person?: PersonParam
  /** Só mudou de lugar: não conta como receita nem despesa. Ausente ao editar: não muda. */
  ownMoney?: boolean
}

export interface Transaction {
  id: UUID
  type: TransactionType
  amount: number
  description: string
  date: ISODate
  account: { id: UUID; name: string }
  destinationAccount?: { id: UUID; name: string }
  category?: { id: UUID; name: string; color?: string; icon?: string }
  notes?: string
  recurring: boolean
  /** Próximo lançamento automático (só na movimentação mais recente da série). */
  nextOccurrence?: ISODate
  /** Compra parcelada: parcelas da mesma compra compartilham o grupo. */
  installmentGroup?: UUID
  installmentNumber?: number
  installmentTotal?: number
  /** Quem lançou (conta família). Ausente em lançamentos automáticos e antigos. */
  createdBy?: UUID
  /** De quem é, na conta família. Ausente = da casa. */
  personId?: UUID
  /** Dinheiro próprio que só mudou de lugar: fora das receitas e despesas. */
  ownMoney?: boolean
  createdAt: ISODateTime
}

/** Lançamento que hoje conta como receita ou despesa, mas parece dinheiro próprio ou crédito do cartão. */
export interface OwnMoneySuggestion {
  id: UUID
  date: ISODate
  description: string
  amount: number
  type: Extract<TransactionType, 'INCOME' | 'EXPENSE'>
  accountName: string
  reason: 'INVESTMENT' | 'OWN_TRANSFER' | 'CARD_CREDIT'
}

export interface TransactionFilters {
  from?: ISODate
  to?: ISODate
  type?: TransactionType
  accountId?: UUID
  categoryId?: UUID
  minAmount?: number
  maxAmount?: number
  recurring?: boolean
  /** Busca na descrição. */
  search?: string
  person?: PersonParam
  /** Só o dia a dia do banco: sem investimentos, resgates nem transferências para si. */
  daily?: boolean
  /** Começa em 0. */
  page?: number
  /** 1 a 100 (padrão 20). */
  size?: number
}

// ---------- Contas a pagar e a receber ----------

export type BillStatus = 'PENDING' | 'OVERDUE' | 'PAID'

export interface BillRequest {
  type: Extract<TransactionType, 'INCOME' | 'EXPENSE'>
  description: string
  amount: number
  dueDate: ISODate
  /** Conta sugerida para pagar/receber. */
  accountId?: UUID
  categoryId: UUID
  notes?: string
  /** Repete todo mês: ao pagar, a do próximo mês é criada. */
  monthly?: boolean
  /** De quem é: id da pessoa ou SHARED (da casa). Ausente: quem lança; ao editar, não muda. */
  person?: PersonParam
}

export interface Bill {
  id: UUID
  type: Extract<TransactionType, 'INCOME' | 'EXPENSE'>
  description: string
  amount: number
  dueDate: ISODate
  account?: { id: UUID; name: string }
  category?: { id: UUID; name: string; color?: string; icon?: string }
  notes?: string
  monthly: boolean
  status: BillStatus
  paidAt?: ISODate
  /** Movimentação do pagamento. */
  transactionId?: UUID
  /** De quem é, na conta família. Ausente = da casa. */
  personId?: UUID
}

export interface BillSummary {
  toPay: number
  toReceive: number
  paid: number
  received: number
  overdue: number
  overdueCount: number
}

export interface BillList {
  bills: Array<Bill>
  summary: BillSummary
}

export interface PayBillRequest {
  accountId: UUID
  /** Padrão: hoje. */
  date?: ISODate
  /** Padrão: o valor da conta. */
  amount?: number
  /** Movimentação que já existe e é este pagamento: nada novo é lançado. */
  transactionId?: UUID
}

/** Movimentação que já existe e pode ser o pagamento de uma conta. */
export interface BillMatch {
  id: UUID
  description: string
  amount: number
  date: ISODate
  account: { id: UUID; name: string }
  /** Mesmo valor e descrição parecida; sem os dois, a pessoa precisa dizer se é este. */
  likely: boolean
}

// ---------- Conta família ----------

export interface HouseholdPerson {
  id: UUID
  name: string
  email: string
  owner: boolean
  since?: ISODateTime
}

export interface Household {
  /** NONE: sem conta família; OWNER: dono dos dados; MEMBER: usa os dados do dono. */
  role: 'NONE' | 'OWNER' | 'MEMBER'
  owner: HouseholdPerson
  /** Dono e membros. */
  people: Array<HouseholdPerson>
  invites: Array<{ id: UUID; email: string; expiresAt: ISODateTime }>
  /** Pessoas que cabem na conta pelo plano do dono, contando com ele. */
  maxMembers: number
  /** O dono é Premium. */
  premium: boolean
}

export interface InviteCreated {
  id: UUID
  email: string
  expiresAt: ISODateTime
  /** Só aparece agora: dá para mandar pelo WhatsApp. */
  link: string
}

export interface InvitePreview {
  ownerName: string
  email: string
  expiresAt: ISODateTime
  /** O convite é para o e-mail de quem está logado. */
  emailMatches: boolean
  /** Quem foi convidado já tem contas próprias. */
  hasOwnData: boolean
}

// ---------- Orçamentos ----------

export type BudgetStatus = 'OK' | 'WARNING' | 'EXCEEDED'

export interface BudgetRequest {
  /** Somente categorias de despesa. */
  categoryId: UUID
  month: YearMonth
  limitAmount: number
  /** % de uso para alerta (1-100, padrão 80). */
  alertThreshold?: number
}

export interface Budget {
  id: UUID
  categoryId: UUID
  categoryName: string
  categoryColor?: string
  categoryIcon?: string
  month: YearMonth
  limitAmount: number
  spent: number
  /** Negativo quando o limite foi ultrapassado. */
  remaining: number
  usedPercentage: number
  alertThreshold: number
  status: BudgetStatus
}

// ---------- Metas ----------

export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED'

export interface GoalRequest {
  name: string
  description?: string
  targetAmount: number
  /** Apenas na criação: valor já guardado. */
  initialAmount?: number
  /** Não pode estar no passado na criação. */
  deadline?: ISODate
  /** Apenas na edição (ex.: cancelar a meta). */
  status?: GoalStatus
  icon?: string
  color?: string
  /** Aporte automático mensal (vazio desliga). */
  autoAmount?: number
  /** Dia do mês do aporte automático (1 a 31). */
  autoDay?: number
  /** O valor guardado acompanha o total da aba Investimentos. */
  linkedToInvestments?: boolean
  /** Renda passiva desejada por mês (só em metas ligadas aos investimentos). */
  passiveIncomeTarget?: number
}

export interface Goal {
  id: UUID
  name: string
  description?: string
  targetAmount: number
  currentAmount: number
  remainingAmount: number
  progressPercentage: number
  deadline?: ISODate
  monthsRemaining?: number
  /** Quanto guardar por mês para cumprir o prazo. */
  monthlyAmountNeeded?: number
  status: GoalStatus
  icon?: string
  color?: string
  autoAmount?: number
  autoDay?: number
  /** Próximo aporte automático. */
  nextAutoDate?: ISODate
  linkedToInvestments?: boolean
  passiveIncomeTarget?: number
  /** Média mensal de proventos hoje (ausente sem a Movimentação da B3). */
  passiveIncome?: number
}

/** Um investimento do plano do mês, com a taxa que a própria pessoa espera. */
export interface ContributionPlanItem {
  name: string
  amount: number
  /** Rendimento esperado em % ao ano (ausente = não informado). */
  annualRate?: number
  /** Quanto investiu de verdade (ausente = ainda não investiu). */
  investedAmount?: number
}

export interface ContributionPlanRequest {
  totalAmount: number
  note?: string
  items: Array<ContributionPlanItem>
}

/** Um mês do diário de aportes. */
export interface ContributionPlan extends ContributionPlanRequest {
  month: YearMonth
}

export interface ContributionRequest {
  /** Positivo = aporte, negativo = resgate. */
  amount: number
  date?: ISODate
  note?: string
}

export interface Contribution {
  id: UUID
  amount: number
  date: ISODate
  note?: string
}

// ---------- Análises / Dashboard ----------

export type Severity = 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL'

export interface CategoryShare {
  categoryId: UUID
  name: string
  color?: string
  icon?: string
  total: number
  percentage: number
}

export interface FinancialSummary {
  month: YearMonth
  totalBalance: number
  income: number
  expense: number
  result: number
  savingsRate: number
  expensesByCategory: Array<CategoryShare>
  incomesByCategory: Array<CategoryShare>
  /** Fora das receitas e despesas do mês: dinheiro próprio e, em ownMoneyIn, receita de investimentos. */
  ownMoneyOut?: number
  ownMoneyIn?: number
  /** As duas partes de totalBalance. */
  accountsBalance?: number
  /** Negativo = a pagar. Sem valor = não há cartão. */
  cardsBalance?: number | null
}

export interface MonthlyTotal {
  month: YearMonth
  income: number
  expense: number
  result: number
}

export interface CategoryComparison {
  categoryId: UUID
  name: string
  color?: string
  current: number
  previous: number
  difference: number
  changePercentage?: number
  trend: 'UP' | 'DOWN' | 'STABLE' | 'NEW'
}

export interface PeriodComparison {
  currentMonth: YearMonth
  previousMonth: YearMonth
  currentIncome: number
  previousIncome: number
  currentExpense: number
  previousExpense: number
  expenseChangePercentage?: number
  categories: Array<CategoryComparison>
}

export interface Anomaly {
  transactionId: UUID
  description: string
  date: ISODate
  categoryName: string
  amount: number
  categoryAverage: number
  reason: string
}

export interface Recommendation {
  type: string
  severity: Severity
  title: string
  message: string
}

export interface BudgetSuggestion {
  categoryId: UUID
  categoryName: string
  averageMonthlySpending: number
  suggestedLimit: number
  currentLimit?: number
}

export interface Dashboard {
  summary: FinancialSummary
  monthlyEvolution: Array<MonthlyTotal>
  accounts: Array<Account>
  budgets: Array<Budget>
  goals: Array<Goal>
  recentTransactions: Array<Transaction>
  unreadNotifications: number
}

// ---------- Assistente financeiro ----------

export interface ChatResponse {
  messageId: UUID
  reply: string
  /** REMOTE = serviço de IA; LOCAL = respostas por regras. */
  source: 'REMOTE' | 'LOCAL'
  suggestions: Array<string>
  createdAt: ISODateTime
}

export interface AssistantMessage {
  id: UUID
  role: 'USER' | 'ASSISTANT'
  content: string
  source?: 'REMOTE' | 'LOCAL'
  createdAt: ISODateTime
}

// ---------- Notícias de investimentos ----------

export type NewsTopic = 'FII' | 'TREASURY' | 'FIXED_INCOME' | 'STOCKS' | 'RATES'

export interface InvestmentNews {
  id: UUID
  title: string
  /** Nome do veículo. */
  source: string
  url: string
  topic: NewsTopic
  publishedAt: ISODateTime
  /** O que a manchete cita da carteira da pessoa (ex.: HGLG11). Falta se a API for mais antiga que o site. */
  cited?: Array<string>
}

export interface VideoChannel {
  id: string
  name: string
  /** Canal que a pessoa escolheu não ver. */
  hidden: boolean
}

export interface InvestmentVideo {
  /** Id do vídeo no YouTube. */
  id: string
  channel: string
  title: string
  publishedAt: ISODateTime
}

export interface InvestmentVideos {
  /** Falso enquanto a chave do YouTube não estiver configurada no servidor. */
  available: boolean
  channels: Array<VideoChannel>
  videos: Array<InvestmentVideo>
}

// ---------- Notificações ----------

export type NotificationType =
  | 'BUDGET_WARNING'
  | 'BUDGET_EXCEEDED'
  | 'GOAL_NEAR'
  | 'GOAL_COMPLETED'
  | 'RECURRING_EXPENSE'
  | 'RECURRING_CREATED'
  | 'BILL_DUE'
  | 'GOAL_AUTO_CONTRIBUTION'
  | 'MONTHLY_SUMMARY'
  | 'B3_IMPORT_REMINDER'
  | 'INVESTMENT_NEWS'
  | 'INSIGHT'

export interface Notification {
  id: UUID
  type: NotificationType
  severity: Severity
  title: string
  message: string
  read: boolean
  createdAt: ISODateTime
}

// ---------- Planos e assinatura ----------

export type Plan = 'FREE' | 'PREMIUM'
export type BillingCycle = 'MONTHLY' | 'YEARLY'
export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'OVERDUE' | 'CANCELED'

/** `max` ausente = ilimitado (Premium). */
export interface LimitUsage {
  used: number
  max?: number
}

/** De onde vem o Premium: assinatura, cortesia sem fim, conta família ou teste grátis. */
export type PremiumSource = 'SUBSCRIPTION' | 'LIFETIME' | 'FAMILY' | 'TRIAL'

export interface PlanOverview {
  plan: Plan
  /** Ausente no plano Grátis. */
  premiumSource?: PremiumSource
  /** Último dia do teste grátis, mesmo que já tenha passado. Ausente = nunca teve. */
  trialEndsOn?: ISODate
  subscription?: {
    status: SubscriptionStatus
    cycle: BillingCycle
    /** Último dia pago: o Premium vale até esta data. */
    currentPeriodEnd?: ISODate
    /** Fatura em aberto no Asaas (Pix, boleto ou cartão). */
    pendingInvoiceUrl?: string
  }
  usage: {
    accounts: LimitUsage
    goals: LimitUsage
    assistantQuestions: LimitUsage
    /** Importações de extrato no mês. */
    imports?: LimitUsage
  }
  prices: { monthly: number; yearly: number }
  /** Limites do plano Grátis, para a comparação de planos. */
  freeLimits: {
    accounts: number
    goals: number
    assistantQuestions: number
    imports?: number
  }
  /** false quando a cobrança não está configurada no back-end. */
  billingEnabled: boolean
}

export interface CheckoutRequest {
  cycle: BillingCycle
  /** Exigido pelo Asaas para emitir a cobrança; não é guardado pela Nummia. */
  cpfCnpj: string
}

// ---------- Importação de extrato ----------

export interface ImportPreviewItem {
  date: ISODate
  description: string
  /** Valor positivo. */
  amount: number
  type: Extract<TransactionType, 'INCOME' | 'EXPENSE'>
  /** Categoria sugerida. */
  categoryId?: UUID
  /** Já existe na conta: no mesmo dia, ou é recorrente ou conta paga em dias próximos. */
  duplicate: boolean
  /** A movimentação parecida de outro dia; com duplicate falso, a pessoa decide. */
  existing?: { date: ISODate; description: string }
  /** Pagamento de fatura: dinheiro que muda de conta, não receita nem despesa. */
  transfer?: boolean
  /** A outra conta da transferência, quando dá para saber. */
  transferAccountId?: UUID
  /** Aplicação ou resgate: investimento que o lançamento atualiza (ex.: "RDB Nubank"). */
  investmentName?: string
  /** Aplicação, resgate ou transferência para si: não é receita nem despesa. */
  ownMoney?: boolean
}

export interface ImportPreview {
  format: 'OFX' | 'CSV'
  items: Array<ImportPreviewItem>
  /** Linhas que não pareciam lançamentos (saldos, totais). */
  skipped: number
}

export interface ImportRequest {
  accountId: UUID
  /** De quem são os lançamentos. Ausente: de quem é a conta. */
  person?: PersonParam
  items: Array<{
    date: ISODate
    description: string
    amount: number
    type: 'INCOME' | 'EXPENSE'
    /** Obrigatória, exceto em transferências. */
    categoryId?: UUID
    /** Vira transferência: INCOME = veio dessa conta, EXPENSE = foi para ela. */
    transferAccountId?: UUID
    /** Aplicação (EXPENSE) soma, resgate (INCOME) tira deste investimento. */
    investmentName?: string
    /** Só atualiza o investimento, sem criar o lançamento (aplicação já importada). */
    investmentOnly?: boolean
    /** Só mudou de lugar: não conta como receita nem despesa. */
    ownMoney?: boolean
  }>
}

// ---------- Investimentos e Open Finance ----------

/** Classes do Open Finance (Pluggy) + CRYPTO e OTHER, só para lançamentos manuais. */
export type InvestmentType =
  | 'FIXED_INCOME'
  | 'SECURITY'
  | 'MUTUAL_FUND'
  | 'EQUITY'
  | 'ETF'
  | 'COE'
  | 'CRYPTO'
  | 'OTHER'

/** B3 = planilha da Área do Investidor; cada importação substitui a anterior. */
export type InvestmentSource = 'MANUAL' | 'OPEN_FINANCE' | 'B3'

export interface InvestmentRequest {
  name: string
  type: InvestmentType
  subtype?: string
  institution?: string
  code?: string
  /** Saldo atual (em criptomoeda com código e quantidade, a API calcula pela cotação). */
  balance?: number
  /** Unidades (ex.: 0,015 BTC). */
  quantity?: number
  /** Quanto foi aplicado (para calcular o rendimento). */
  investedAmount?: number
  /** Ex.: 110 (110% do CDI) ou 12,5 (12,5% a.a.). */
  annualRate?: number
  /** CDI, SELIC, IPCA... (vazio = taxa prefixada). */
  rateType?: string
  dueDate?: ISODate
  note?: string
}

export interface Investment extends InvestmentRequest {
  id: UUID
  source: InvestmentSource
  connectionId?: UUID
  /** Saldo menos o aplicado (ausente se o aplicado não é conhecido). */
  profit?: number
  balance: number
  updatedAt: string
  /** Setor da empresa, como ela informa à CVM (só em ações). */
  sector?: string
  /** O que o fundo imobiliário tem na carteira, pelo informe da CVM. */
  fundType?: 'BRICK' | 'PAPER' | 'FUNDS' | 'HYBRID'
}

export interface InvestmentTypeShare {
  type: InvestmentType
  balance: number
  /** 0 a 100. */
  percent: number
  count: number
}

export interface InvestmentSummary {
  totalBalance: number
  /** Só dos investimentos com valor aplicado conhecido. */
  totalInvested: number
  profit: number
  profitPercent?: number
  count: number
  byType: Array<InvestmentTypeShare>
}

export interface AssetIncome {
  name: string
  /** Ausente em renda fixa e Tesouro. */
  ticker?: string
  /** Zero = já saiu da carteira. */
  quantity: number
  /** Ausente se a posição está zerada ou o histórico não basta. */
  averagePrice?: number
  incomplete: boolean
  last12Months: number
  total: number
}

/** Proventos e preço médio, da planilha de Movimentação da B3. */
export interface InvestmentIncome {
  /** Período importado (ausente se nada foi importado). */
  from?: ISODate
  to?: ISODate
  monthlyAverage?: number
  last12Months: number
  months: Array<{ month: string; amount: number }>
  assets: Array<AssetIncome>
  /** Estimativa dos próximos meses; vazia sem base, ausente em servidor antigo. */
  forecast?: Array<IncomeForecast>
  /** Ausente em servidor antigo. */
  history?: InvestmentHistory
}

/** Fim de cada mês, desde a primeira movimentação: custo da carteira e proventos já recebidos. */
export interface InvestmentHistory {
  months: Array<{ month: string; invested: number; income: number }>
  /** Códigos fora das contas, por falta de histórico na planilha. */
  excluded: Array<string>
}

export interface IncomeForecast {
  month: string
  amount: number
  assets: Array<{ ticker: string; amount: number }>
}

/** Mês "AAAA-MM" e valor. */
export interface MonthValue {
  month: string
  value: number
}

export type FundAssetKind = 'PROPERTIES' | 'CREDIT' | 'FUNDS' | 'CASH' | 'OTHER'

/** FII, pelos informes da CVM. Percentuais de 0 a 100; ausente = não informado ou não confiável. */
export interface FundData {
  name: string
  segment?: string
  management?: string
  administrator?: string
  startDate?: ISODate
  referenceDate: ISODate
  netAssets?: number
  units?: number
  unitValue?: number
  holders?: number
  dividendYield12?: number
  unitValueHistory: Array<MonthValue>
  composition: Array<{ kind: FundAssetKind; percent: number }>
  /** Ausente se o fundo não tem imóveis próprios para alugar. */
  properties?: {
    referenceDate: ISODate
    count: number
    vacancy?: number
    largest: Array<{ name: string; revenuePercent: number }>
  }
  cnpj?: string
  /** Público-alvo, como o fundo informa. */
  investors?: string
  term?: string
  termEnd?: ISODate
  /** Paga em 12 meses, em % do patrimônio. */
  administrationFee12?: number
  /** Rendimento por cota do último informe. */
  lastIncome?: MonthValue
}

/** Empresa listada, pelos balanços da CVM. "12" = soma dos últimos 12 meses. */
export interface CompanyData {
  name: string
  sector?: string
  referenceDate: ISODate
  netIncome12?: number
  revenue12?: number
  equity?: number
  returnOnEquity?: number
  netMargin?: number
  earningsPerShare?: number
  bookValuePerShare?: number
  /** 1 em ação comum. */
  sharesPerUnit: number
}

export interface AssetPayment {
  date: ISODate
  /** Como a B3 chama, sem acento: rendimento, dividendo... */
  kind: string
  perUnit?: number
  amount: number
}

/** Um investimento com os dados públicos do ativo. */
export interface AssetDetails {
  investment: Investment
  /** Ausente em renda fixa, Tesouro e outros sem código. */
  ticker?: string
  price?: number
  priceToBook?: number
  priceToEarnings?: number
  /** MOVEMENTS = o que pagou à pessoa; CVM = informado pelo fundo; COMPANY = fluxo de caixa da empresa. */
  dividendYield?: { percent: number; source: 'MOVEMENTS' | 'CVM' | 'COMPANY' }
  /** Desdobro, grupamento ou bonificação depois do informe: P/VP e P/L ficam de fora. */
  eventAfterReport: boolean
  fund?: FundData
  company?: CompanyData
  payments: Array<AssetPayment>
  receivedLast12Months?: number
  /** Última cotação da bolsa, com atraso. Sem ela, as contas usam `price`. */
  quote?: { price: number; at: string }
  /** Os dados públicos ainda estão sendo baixados pela primeira vez. */
  dataPending: boolean
}

/** Status do item na Pluggy. */
export type OpenFinanceStatus =
  'UPDATED' | 'UPDATING' | 'LOGIN_ERROR' | 'OUTDATED' | 'WAITING_USER_INPUT'

export interface OpenFinanceConnection {
  id: UUID
  institution: string
  imageUrl?: string
  primaryColor?: string
  status: OpenFinanceStatus | string
  errorMessage?: string
  lastSyncedAt?: string
  investments: number
}

/** Conta ou cartão de uma conexão do MeuPluggy, para o extrato automático. */
export interface BankFeed {
  id: UUID
  connectionId: UUID
  institution: string
  name: string
  number?: string
  kind: 'BANK' | 'CREDIT'
  /** Saldo informado pelo banco; no cartão, o limite usado. */
  balance?: number
  /** Conta do Nummia que recebe os lançamentos. Ausente = desligado. */
  accountId?: UUID
  accountName?: string
  startDate?: ISODate
  lastSyncedAt?: string
  /** Só nas desligadas. */
  suggestion?: {
    enable: boolean
    /** Ausente = criar uma conta com `newName`. */
    accountId?: UUID
    newName: string
    newType: AccountType
    startDate: ISODate
  }
  /** O extrato também está nesta outra conta: tudo conta em dobro. */
  duplicate?: { accountId: UUID; accountName: string }
}

export interface BankFeedChoice {
  feedId: UUID
  accountId?: UUID
  startDate?: ISODate
}

export interface BankFeedSyncResult {
  created: number
  matched: number
  converted: number
}

export interface OpenFinanceAvailability {
  /** Esta conta pode conectar. */
  enabled: boolean
  includeSandbox: boolean
  /** O plano permite mais uma conexão. */
  canConnect: boolean
  /** Ausente = ilimitado. */
  maxConnections?: number
  /** Conecta colando o código do MeuPluggy, sem o widget. */
  personal?: boolean
}

export interface ConnectToken {
  accessToken: string
  /** Reconexão: o widget abre direto nesse item. */
  updateItemId?: string
  includeSandbox: boolean
}
