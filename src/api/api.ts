/**
 * NUMMIA — cliente Axios com autenticação JWT e renovação automática do token.
 * Fonte: Nummia-Back (docs/frontend/api.ts), com três ajustes para este projeto:
 * - a URL vem de `env` (src/lib/env.ts);
 * - em modo demonstração, um adapter responde às requisições sem back-end;
 * - o redirecionamento de sessão expirada é feito pelo router (respeita o base path).
 */
import axios from 'axios'
import type { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { env } from '#/lib/env'
import { notifyPlanLimit } from '#/features/billing/plan-limit'
import type { PlanLimit } from '#/features/billing/plan-limit'
import { dropPrefetched } from '#/lib/query-cache'
import { clearSignupSource, getSignupSource } from '#/lib/signup-source'
import {
  markServerReachable,
  markServerUnreachable,
  wakeServer,
} from './server-wakeup'
import type {
  Account,
  AccountRequest,
  Anomaly,
  ApiError,
  AssistantMessage,
  AuthResponse,
  BankFeed,
  BankFeedChoice,
  BankFeedSyncResult,
  Bill,
  BillList,
  BillMatch,
  BillRequest,
  Budget,
  BudgetRequest,
  BudgetSuggestion,
  Category,
  CategoryRequest,
  CategoryType,
  ChangePasswordRequest,
  ChatResponse,
  CheckoutRequest,
  ConnectToken,
  Contribution,
  ContributionRequest,
  Dashboard,
  DeleteScope,
  FinancialSummary,
  ForgotPasswordRequest,
  ContributionPlan,
  ContributionPlanRequest,
  Goal,
  GoalRequest,
  GoalStatus,
  Household,
  ImportPreview,
  ImportRequest,
  Invoice,
  AssetDetails,
  Investment,
  InvestmentRequest,
  InvestmentIncome,
  InvestmentNews,
  InvestmentVideos,
  InvestmentSummary,
  InviteCreated,
  InvitePreview,
  LoginRequest,
  MonthlyTotal,
  NewsTopic,
  Notification,
  OpenFinanceAvailability,
  OpenFinanceConnection,
  OwnMoneySuggestion,
  Page,
  PayBillRequest,
  PeriodComparison,
  PersonParam,
  PlanOverview,
  Recommendation,
  RecoveryCodes,
  RegisterRequest,
  ResetPasswordRequest,
  Transaction,
  TransactionFilters,
  TransactionRequest,
  TwoFactorChallengeResponse,
  TwoFactorSetup,
  TwoFactorStatus,
  UUID,
  UpdateProfileRequest,
  User,
  YearMonth,
} from './types'

// ---------- Armazenamento dos tokens ----------
// Simples para o MVP. Para mais segurança, mantenha o accessToken só em memória.
const ACCESS_KEY = 'nummia.accessToken'
const REFRESH_KEY = 'nummia.refreshToken'

function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export const tokenStorage = {
  get access() {
    return read(ACCESS_KEY)
  },
  get refresh() {
    return read(REFRESH_KEY)
  },
  save(auth: AuthResponse) {
    try {
      localStorage.setItem(ACCESS_KEY, auth.accessToken)
      localStorage.setItem(REFRESH_KEY, auth.refreshToken)
    } catch {
      /* armazenamento indisponível */
    }
  },
  clear() {
    try {
      localStorage.removeItem(ACCESS_KEY)
      localStorage.removeItem(REFRESH_KEY)
    } catch {
      /* armazenamento indisponível */
    }
  },
}

export const http = axios.create({
  baseURL: `${env.apiUrl}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20_000,
  // Carregado à parte: o simulador não pesa no app de verdade.
  ...(env.useMocks
    ? {
        adapter: async (config: InternalAxiosRequestConfig) =>
          (await import('./mock/adapter')).mockAdapter(config),
      }
    : {}),
})

http.interceptors.request.use((config) => {
  const token = tokenStorage.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ---------- Renovação automática em 401 ----------
// O refresh token é de uso único (rotação): várias requisições que falham ao mesmo
// tempo precisam compartilhar UMA chamada de /auth/refresh.
let refreshing: Promise<string> | null = null

/** Chamado quando a sessão expira de vez. Registrado pelo router (src/router.tsx). */
let onSessionExpired: () => void = () => undefined
export function setOnSessionExpired(fn: () => void) {
  onSessionExpired = fn
}

/** A sessão acabou de vez (diferente de uma falha de rede ao renovar). */
class SessionExpiredError extends Error {}

async function refreshAccessToken(failedToken: string | null): Promise<string> {
  const refreshToken = tokenStorage.refresh
  if (!refreshToken) throw new SessionExpiredError('Sem refresh token')
  // Outra aba já renovou enquanto esta esperava: usa o token dela.
  const current = tokenStorage.access
  if (current && current !== failedToken) return current
  // Usa axios "puro" (sem interceptors) para não entrar em loop de 401.
  const { data } = await axios.post<AuthResponse>(
    `${http.defaults.baseURL}/auth/refresh`,
    { refreshToken },
    { adapter: http.defaults.adapter },
  )
  tokenStorage.save(data)
  return data.accessToken
}

/**
 * O refresh token é compartilhado por todas as abas (localStorage). A trava garante que só
 * uma delas renova por vez. Em navegadores sem Web Locks, o back-end tolera por alguns
 * segundos o token recém-trocado.
 */
function refreshOnce(failedToken: string | null): Promise<string> {
  const locks = (navigator as Partial<Navigator>).locks
  const run = () => refreshAccessToken(failedToken)
  return locks ? locks.request('nummia.refresh', run) : run()
}

/** Sem resposta (rede/timeout) ou gateway do Render enquanto a API acorda. */
function isServerUnavailable(error: AxiosError) {
  const status = error.response?.status
  return !error.response || status === 502 || status === 503 || status === 504
}

http.interceptors.response.use(
  (response) => {
    markServerReachable()
    if (response.config.method !== 'get') dropPrefetched()
    return response
  },
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean; _woke?: boolean })
      | undefined
    if (error.response && !isServerUnavailable(error)) markServerReachable()
    if (error.response?.status === 402) {
      const data = error.response.data as
        { limit?: PlanLimit; detail?: string } | undefined
      notifyPlanLimit({ limit: data?.limit, message: data?.detail })
    }
    // API hibernada (cold start do Render): espera acordar e repete uma vez.
    // Só para GET, que pode ser repetido sem efeito colateral.
    if (
      original &&
      !original._woke &&
      original.method?.toLowerCase() === 'get' &&
      axios.isAxiosError(error) &&
      error.code !== 'ERR_CANCELED' &&
      isServerUnavailable(error)
    ) {
      original._woke = true
      markServerUnreachable()
      if (await wakeServer()) return http(original)
    }
    const isAuthCall = original?.url?.startsWith('/auth/')
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isAuthCall
    ) {
      original._retry = true
      const failedToken =
        String(original.headers.Authorization ?? '').replace('Bearer ', '') ||
        null
      try {
        refreshing ??= refreshOnce(failedToken).finally(() => {
          refreshing = null
        })
        const token = await refreshing
        original.headers.Authorization = `Bearer ${token}`
        return await http(original)
      } catch (cause) {
        // Só sai da conta se a API recusou a renovação. Queda de internet ou API
        // iniciando mantém a sessão: a próxima tentativa renova.
        const refused =
          cause instanceof SessionExpiredError ||
          (axios.isAxiosError(cause) &&
            cause.config?.url?.endsWith('/auth/refresh') &&
            (cause.response?.status === 401 || cause.response?.status === 400))
        if (!refused) return Promise.reject(cause)
        tokenStorage.clear()
        onSessionExpired()
      }
    }
    return Promise.reject(error)
  },
)

function problem(error: unknown): Partial<ApiError> | undefined {
  if (axios.isAxiosError(error)) {
    return error.response?.data as Partial<ApiError> | undefined
  }
  return undefined
}

/** Extrai a mensagem amigável de um erro da API (campo "detail" ou erros por campo). */
export function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = problem(error)
    if (data?.errors) return Object.values(data.errors).join('\n')
    if (data?.detail) return data.detail
    if (!error.response) {
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
        return 'O servidor demorou para responder. Tente novamente em instantes.'
      return 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'
    }
    if ([502, 503, 504].includes(error.response.status))
      return 'O servidor está iniciando. Aguarde alguns segundos e tente novamente.'
  }
  return 'Ocorreu um erro inesperado.'
}

/** Erros por campo (HTTP 400), para exibir embaixo de cada input. */
export function apiFieldErrors(error: unknown): Record<string, string> {
  return problem(error)?.errors ?? {}
}

/** O erro veio de uma chamada à API (e não do navegador). */
export const isApiError = (error: unknown) => axios.isAxiosError(error)

export function apiErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined
}

// ---------- Endpoints ----------

/** Cabeçalho com o token do Cloudflare Turnstile (login, cadastro e esqueci a senha). */
function captcha(token?: string) {
  return token ? { headers: { 'X-Turnstile-Token': token } } : undefined
}

export const authApi = {
  async register(body: RegisterRequest, captchaToken?: string) {
    await wakeServer()
    const { data } = await http.post<AuthResponse>(
      '/auth/register',
      { ...body, source: body.source ?? getSignupSource() },
      captcha(captchaToken),
    )
    tokenStorage.save(data)
    clearSignupSource()
    return data
  },
  /** Com 2FA ativada, devolve um desafio em vez dos tokens (ver loginTwoFactor). */
  async login(body: LoginRequest, captchaToken?: string) {
    await wakeServer()
    const { data } = await http.post<AuthResponse | TwoFactorChallengeResponse>(
      '/auth/login',
      body,
      captcha(captchaToken),
    )
    if ('twoFactorRequired' in data) return data
    tokenStorage.save(data)
    return data
  },
  /** Segunda etapa do login: código do app autenticador ou de recuperação. */
  async loginTwoFactor(challengeToken: string, code: string) {
    const { data } = await http.post<AuthResponse>('/auth/login/2fa', {
      challengeToken,
      code,
    })
    tokenStorage.save(data)
    return data
  },
  async logout() {
    const refreshToken = tokenStorage.refresh
    tokenStorage.clear()
    if (refreshToken)
      await http.post('/auth/logout', { refreshToken }).catch(() => undefined)
  },
  /** Sempre responde 204, exista ou não uma conta com o e-mail. */
  forgotPassword: async (
    body: ForgotPasswordRequest,
    captchaToken?: string,
  ) => {
    await wakeServer()
    return http.post<void>('/auth/forgot-password', body, captcha(captchaToken))
  },
  /** Troca a senha com o token do e-mail; encerra todas as sessões abertas. */
  resetPassword: async (body: ResetPasswordRequest) => {
    await wakeServer()
    return http.post<void>('/auth/reset-password', body)
  },
}

export const userApi = {
  me: () => http.get<User>('/users/me').then((r) => r.data),
  update: (body: UpdateProfileRequest) =>
    http.put<User>('/users/me', body).then((r) => r.data),
  changePassword: (body: ChangePasswordRequest) =>
    http.put<void>('/users/me/password', body),
  deleteAccount: (password: string) =>
    http.delete<void>('/users/me', { data: { password } }),
}

/** Verificação em duas etapas (app autenticador). */
export const twoFactorApi = {
  status: () => http.get<TwoFactorStatus>('/users/me/2fa').then((r) => r.data),
  /** Gera o segredo e o QR code; a 2FA só é ativada em enable(). */
  setup: () =>
    http.post<TwoFactorSetup>('/users/me/2fa/setup', {}).then((r) => r.data),
  enable: (code: string) =>
    http
      .post<RecoveryCodes>('/users/me/2fa/enable', { code })
      .then((r) => r.data),
  disable: (password: string, code: string) =>
    http.post<void>('/users/me/2fa/disable', { password, code }),
  regenerateRecoveryCodes: (code: string) =>
    http
      .post<RecoveryCodes>('/users/me/2fa/recovery-codes', { code })
      .then((r) => r.data),
}

/** Planos Grátis/Premium e assinatura (cobrança pelo Asaas). */
export const billingApi = {
  plan: () => http.get<PlanOverview>('/billing/plan').then((r) => r.data),
  /** Devolve a fatura do Asaas, onde o usuário paga com Pix, boleto ou cartão. */
  checkout: (body: CheckoutRequest) =>
    http
      .post<{ invoiceUrl: string }>('/billing/checkout', body)
      .then((r) => r.data),
  cancel: () => http.post<void>('/billing/cancel', {}),
}

/** Erro 402 da API: limite do plano Grátis atingido. */
export function isPlanLimitError(error: unknown) {
  return apiErrorStatus(error) === 402
}

export const accountApi = {
  list: (includeArchived = false, person?: PersonParam) =>
    http
      .get<Array<Account>>('/accounts', { params: { includeArchived, person } })
      .then((r) => r.data),
  get: (id: UUID) => http.get<Account>(`/accounts/${id}`).then((r) => r.data),
  create: (body: AccountRequest) =>
    http.post<Account>('/accounts', body).then((r) => r.data),
  update: (id: UUID, body: AccountRequest) =>
    http.put<Account>(`/accounts/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/accounts/${id}`),
  /** Fatura do cartão no mês do vencimento; sem mês, a fatura aberta hoje. */
  invoice: (id: UUID, month?: YearMonth) =>
    http
      .get<Invoice>(`/accounts/${id}/invoice`, { params: { month } })
      .then((r) => r.data),
  /** As últimas fechadas (`past`), a aberta e as próximas, só com os totais. */
  invoices: (id: UUID, count = 12, past = 0) =>
    http
      .get<Array<Invoice>>(`/accounts/${id}/invoices`, {
        params: { count, past },
      })
      .then((r) => r.data),
}

export const billApi = {
  /** Contas do mês e, por padrão, as pendentes vencidas antes dele. */
  list: (month: YearMonth, person?: PersonParam, includeOverdue = true) =>
    http
      .get<BillList>('/bills', { params: { month, person, includeOverdue } })
      .then((r) => r.data),
  create: (body: BillRequest) =>
    http.post<Bill>('/bills', body).then((r) => r.data),
  update: (id: UUID, body: BillRequest) =>
    http.put<Bill>(`/bills/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/bills/${id}`),
  /** Movimentações que já existem e podem ser o pagamento desta conta. */
  matches: (id: UUID) =>
    http.get<Array<BillMatch>>(`/bills/${id}/matches`).then((r) => r.data),
  pay: (id: UUID, body: PayBillRequest) =>
    http.post<Bill>(`/bills/${id}/pay`, body).then((r) => r.data),
  unpay: (id: UUID) =>
    http.post<Bill>(`/bills/${id}/unpay`, {}).then((r) => r.data),
}

export const householdApi = {
  overview: () => http.get<Household>('/household').then((r) => r.data),
  invite: (email: string) =>
    http
      .post<InviteCreated>('/household/invites', { email })
      .then((r) => r.data),
  cancelInvite: (id: UUID) => http.delete<void>(`/household/invites/${id}`),
  preview: (token: string) =>
    http
      .get<InvitePreview>(
        `/household/invites/token/${encodeURIComponent(token)}`,
      )
      .then((r) => r.data),
  accept: (token: string) =>
    http
      .post<Household>(
        `/household/invites/token/${encodeURIComponent(token)}/accept`,
        {},
      )
      .then((r) => r.data),
  removeMember: (memberId: UUID) =>
    http.delete<void>(`/household/members/${memberId}`),
  leave: () => http.post<void>('/household/leave', {}),
}

export const categoryApi = {
  list: (type?: CategoryType) =>
    http
      .get<Array<Category>>('/categories', { params: { type } })
      .then((r) => r.data),
  get: (id: UUID) =>
    http.get<Category>(`/categories/${id}`).then((r) => r.data),
  create: (body: CategoryRequest) =>
    http.post<Category>('/categories', body).then((r) => r.data),
  update: (id: UUID, body: CategoryRequest) =>
    http.put<Category>(`/categories/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/categories/${id}`),
}

export const transactionApi = {
  list: (filters: TransactionFilters = {}) =>
    http
      .get<Page<Transaction>>('/transactions', { params: filters })
      .then((r) => r.data),
  get: (id: UUID) =>
    http.get<Transaction>(`/transactions/${id}`).then((r) => r.data),
  create: (body: TransactionRequest) =>
    http.post<Transaction>('/transactions', body).then((r) => r.data),
  update: (id: UUID, body: TransactionRequest) =>
    http.put<Transaction>(`/transactions/${id}`, body).then((r) => r.data),
  /** Parcelas: scope THIS (só esta), FUTURE (esta e as próximas) ou ALL (a compra toda). */
  remove: (id: UUID, scope?: DeleteScope) =>
    http.delete<void>(`/transactions/${id}`, {
      params: scope ? { scope } : undefined,
    }),
  /** Lê um extrato OFX/CSV e devolve os lançamentos para revisão (não grava nada). */
  importPreview: (accountId: UUID, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return http
      .post<ImportPreview>('/transactions/import/preview', form, {
        params: { accountId },
        // O padrão do http é JSON; com multipart o axios completa o boundary.
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
  /** CSV das movimentações com os filtros informados (todas, sem filtro). */
  exportCsv: (filters: Omit<TransactionFilters, 'page' | 'size'> = {}) =>
    http
      .get<Blob>('/transactions/export', {
        params: filters,
        responseType: 'blob',
      })
      .then((r) => r.data),
  /** O mesmo que exportCsv, em planilha .xlsx formatada, com totais e resumo por categoria. */
  exportXlsx: (filters: Omit<TransactionFilters, 'page' | 'size'> = {}) =>
    http
      .get<Blob>('/transactions/export/xlsx', {
        params: filters,
        responseType: 'blob',
      })
      .then((r) => r.data),
  /** Lançamentos que parecem dinheiro próprio e ainda contam nas receitas e despesas. */
  ownMoneySuggestions: () =>
    http
      .get<Array<OwnMoneySuggestion>>('/transactions/own-money/suggestions')
      .then((r) => r.data),
  markOwnMoney: (ids: Array<UUID>, ownMoney: boolean) =>
    http
      .post<{ updated: number }>('/transactions/own-money', { ids, ownMoney })
      .then((r) => r.data),
  importConfirm: (body: ImportRequest) =>
    http
      .post<{ imported: number; investmentsUpdated?: number }>(
        '/transactions/import',
        body,
      )
      .then((r) => r.data),
}

export const budgetApi = {
  list: (month?: YearMonth) =>
    http
      .get<Array<Budget>>('/budgets', { params: { month } })
      .then((r) => r.data),
  get: (id: UUID) => http.get<Budget>(`/budgets/${id}`).then((r) => r.data),
  create: (body: BudgetRequest) =>
    http.post<Budget>('/budgets', body).then((r) => r.data),
  update: (id: UUID, body: BudgetRequest) =>
    http.put<Budget>(`/budgets/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/budgets/${id}`),
  copy: (from: YearMonth, to: YearMonth) =>
    http.post<Array<Budget>>('/budgets/copy', { from, to }).then((r) => r.data),
}

export const goalApi = {
  list: (status?: GoalStatus) =>
    http.get<Array<Goal>>('/goals', { params: { status } }).then((r) => r.data),
  get: (id: UUID) => http.get<Goal>(`/goals/${id}`).then((r) => r.data),
  create: (body: GoalRequest) =>
    http.post<Goal>('/goals', body).then((r) => r.data),
  update: (id: UUID, body: GoalRequest) =>
    http.put<Goal>(`/goals/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/goals/${id}`),
  contribute: (id: UUID, body: ContributionRequest) =>
    http.post<Goal>(`/goals/${id}/contributions`, body).then((r) => r.data),
  contributions: (id: UUID) =>
    http
      .get<Array<Contribution>>(`/goals/${id}/contributions`)
      .then((r) => r.data),
}

/** Diário de aportes: o plano de cada mês. */
export const contributionPlanApi = {
  list: () =>
    http
      .get<Array<ContributionPlan>>('/contribution-plans')
      .then((r) => r.data),
  save: (month: YearMonth, body: ContributionPlanRequest) =>
    http
      .put<ContributionPlan>(`/contribution-plans/${month}`, body)
      .then((r) => r.data),
}

export const investmentApi = {
  list: () => http.get<Array<Investment>>('/investments').then((r) => r.data),
  summary: () =>
    http.get<InvestmentSummary>('/investments/summary').then((r) => r.data),
  /** Proventos por mês e por ativo, com o preço médio. */
  income: () =>
    http.get<InvestmentIncome>('/investments/income').then((r) => r.data),
  /** Um ativo com P/VP, P/L, rendimento e os dados do fundo ou da empresa. */
  details: (id: UUID) =>
    http.get<AssetDetails>(`/investments/${id}/details`).then((r) => r.data),
  create: (body: InvestmentRequest) =>
    http.post<Investment>('/investments', body).then((r) => r.data),
  update: (id: UUID, body: InvestmentRequest) =>
    http.put<Investment>(`/investments/${id}`, body).then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/investments/${id}`),
  /** Planilha da B3: Posição (substitui a anterior) ou Movimentação (proventos e preço médio). */
  importB3: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return http
      .post<{ imported: number; movements?: number }>(
        '/investments/import/b3',
        form,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        },
      )
      .then((r) => r.data)
  },
  /** Remove os investimentos e proventos que vieram das planilhas da B3. */
  clearB3: () => http.delete<void>('/investments/import/b3'),
  /** Remove só a Posição: os proventos e o preço médio ficam. */
  clearB3Positions: () => http.delete<void>('/investments/import/b3/positions'),
}

/** Notícias de investimentos e o aviso diário (de cada pessoa, desligado no começo). */
export const newsApi = {
  list: (topic?: NewsTopic, mine = false, page = 0, size = 20) =>
    http
      .get<Page<InvestmentNews>>('/investments/news', {
        params: { topic, mine, page, size },
      })
      .then((r) => r.data),
  videos: () =>
    http.get<InvestmentVideos>('/investments/news/videos').then((r) => r.data),
  hideChannels: (channels: Array<string>) =>
    http.put<void>('/investments/news/videos/hidden', { channels }),
  alerts: () =>
    http
      .get<{ enabled: boolean }>('/investments/news/alerts')
      .then((r) => r.data.enabled),
  setAlerts: (enabled: boolean) =>
    http.put<void>('/investments/news/alerts', { enabled }),
}

/** Conexões com bancos e corretoras pelo Open Finance (Pluggy). */
export const openFinanceApi = {
  status: () =>
    http
      .get<OpenFinanceAvailability>('/open-finance/status')
      .then((r) => r.data),
  connections: () =>
    http
      .get<Array<OpenFinanceConnection>>('/open-finance/connections')
      .then((r) => r.data),
  /** Sem connectionId: conexão nova. Com: reconectar a existente. */
  connectToken: (connectionId?: UUID) =>
    http
      .post<ConnectToken>('/open-finance/connect-token', { connectionId })
      .then((r) => r.data),
  /** Com connectionId, troca o código de uma conexão do MeuPluggy. */
  register: (itemId: string, connectionId?: UUID) =>
    http
      .post<OpenFinanceConnection>('/open-finance/connections', {
        itemId,
        connectionId,
      })
      .then((r) => r.data),
  sync: (id: UUID) =>
    http
      .post<OpenFinanceConnection>(`/open-finance/connections/${id}/sync`)
      .then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/open-finance/connections/${id}`),
}

/** Extrato automático das contas conectadas pelo MeuPluggy. */
/** A primeira vez traz até 12 meses de lançamentos, o que passa do limite normal de espera. */
const BANK_FEED_TIMEOUT = 120_000

export const bankFeedApi = {
  list: () =>
    http.get<Array<BankFeed>>('/open-finance/feeds').then((r) => r.data),
  activate: (feeds: Array<BankFeedChoice>) =>
    http
      .post<BankFeedSyncResult>(
        '/open-finance/feeds/activate',
        { feeds },
        { timeout: BANK_FEED_TIMEOUT },
      )
      .then((r) => r.data),
  sync: () =>
    http
      .post<BankFeedSyncResult>('/open-finance/feeds/sync', undefined, {
        timeout: BANK_FEED_TIMEOUT,
      })
      .then((r) => r.data),
  /** Junta o extrato repetido na conta que já tinha os lançamentos. */
  merge: (id: UUID) =>
    http
      .post<BankFeedSyncResult>(`/open-finance/feeds/${id}/merge`, undefined, {
        timeout: BANK_FEED_TIMEOUT,
      })
      .then((r) => r.data),
  turnOff: (id: UUID, removeTransactions: boolean) =>
    http.delete<void>(`/open-finance/feeds/${id}`, {
      params: { removeTransactions },
    }),
}

export const dashboardApi = {
  get: (month?: YearMonth, person?: PersonParam) =>
    http
      .get<Dashboard>('/dashboard', { params: { month, person } })
      .then((r) => r.data),
}

export const analysisApi = {
  summary: (month?: YearMonth, person?: PersonParam) =>
    http
      .get<FinancialSummary>('/analysis/summary', { params: { month, person } })
      .then((r) => r.data),
  evolution: (until?: YearMonth, months = 6, person?: PersonParam) =>
    http
      .get<Array<MonthlyTotal>>('/analysis/evolution', {
        params: { until, months, person },
      })
      .then((r) => r.data),
  comparison: (month?: YearMonth, person?: PersonParam) =>
    http
      .get<PeriodComparison>('/analysis/comparison', {
        params: { month, person },
      })
      .then((r) => r.data),
  anomalies: (month?: YearMonth, person?: PersonParam) =>
    http
      .get<Array<Anomaly>>('/analysis/anomalies', { params: { month, person } })
      .then((r) => r.data),
  recommendations: (month?: YearMonth) =>
    http
      .get<Array<Recommendation>>('/analysis/recommendations', {
        params: { month },
      })
      .then((r) => r.data),
  budgetSuggestions: () =>
    http
      .get<Array<BudgetSuggestion>>('/analysis/budget-suggestions')
      .then((r) => r.data),
}

export const assistantApi = {
  chat: (message: string) =>
    http.post<ChatResponse>('/assistant/chat', { message }).then((r) => r.data),
  messages: (limit = 50) =>
    http
      .get<Array<AssistantMessage>>('/assistant/messages', {
        params: { limit },
      })
      .then((r) => r.data),
  clear: () => http.delete<void>('/assistant/messages'),
}

export const notificationApi = {
  list: (unreadOnly = false, page = 0, size = 20) =>
    http
      .get<Page<Notification>>('/notifications', {
        params: { unreadOnly, page, size },
      })
      .then((r) => r.data),
  unreadCount: () =>
    http
      .get<{ count: number }>('/notifications/unread-count')
      .then((r) => r.data.count),
  markRead: (id: UUID) =>
    http.patch<Notification>(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () =>
    http
      .patch<{ updated: number }>('/notifications/read-all')
      .then((r) => r.data),
  remove: (id: UUID) => http.delete<void>(`/notifications/${id}`),
}

/** Notificações no aparelho (Web Push). */
export const pushApi = {
  key: () =>
    http.get<{ publicKey: string }>('/push/key').then((r) => r.data.publicKey),
  subscribe: (body: { endpoint: string; p256dh: string; auth: string }) =>
    http.post<void>('/push/subscriptions', body),
  unsubscribe: (endpoint: string) =>
    http.post<void>('/push/subscriptions/remove', { endpoint }),
  /** Manda um aviso de teste e devolve quantos aparelhos receberam. */
  test: () =>
    http.post<{ sent: number }>('/push/test', {}).then((r) => r.data.sent),
}

/** Motivos da pesquisa "por que você usa o Nummia" (códigos do back). */
export type UsageReason =
  | 'ORGANIZAR'
  | 'DIVIDAS'
  | 'ECONOMIZAR'
  | 'CARTAO'
  | 'FAMILIA'
  | 'PLANILHA'
  | 'OUTRO_APP'
  | 'OUTRO'

export interface UsageSurveyAnswer {
  reasons: Array<UsageReason>
  otherReason?: string
  missing?: string
}

/** Pesquisa curta mostrada uma vez, a partir de um dia de conta. */
export const surveyApi = {
  status: () =>
    http.get<{ pending: boolean }>('/survey/usage').then((r) => r.data),
  answer: (body: UsageSurveyAnswer) => http.post<void>('/survey/usage', body),
  dismiss: () => http.post<void>('/survey/usage/dismiss'),
}

export interface WhatsappStatus {
  /** false = recurso desligado no servidor. */
  available: boolean
  connected: boolean
  phone?: string
  defaultAccountId?: UUID
  /** false = acabaram as confirmações do mês; os gastos continuam entrando. */
  repliesAvailable: boolean
}

export interface WhatsappLinkCode {
  message: string
  link: string
  expiresAt: string
}

/** Lançar gastos mandando mensagem no WhatsApp. */
export const whatsappApi = {
  status: () => http.get<WhatsappStatus>('/whatsapp').then((r) => r.data),
  createCode: () =>
    http.post<WhatsappLinkCode>('/whatsapp/link-code').then((r) => r.data),
  setDefaultAccount: (accountId: UUID | null) =>
    http.put<void>('/whatsapp/default-account', { accountId }),
  disconnect: () => http.delete<void>('/whatsapp'),
}
