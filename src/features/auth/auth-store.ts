import { useSyncExternalStore } from 'react'
import { authApi, tokenStorage, userApi } from '#/api/api'
import type {
  LoginRequest,
  RegisterRequest,
  TwoFactorChallengeResponse,
  User,
} from '#/api/types'
import { disablePush } from '#/features/push/push'
import { clearCache } from '#/lib/query-cache'

const USER_KEY = 'nummia.user'

function readUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

let user: User | null = readUser()
const listeners = new Set<() => void>()

function setUser(next: User | null) {
  if (next?.id !== user?.id) clearCache()
  user = next
  try {
    if (next) localStorage.setItem(USER_KEY, JSON.stringify(next))
    else localStorage.removeItem(USER_KEY)
  } catch {
    /* armazenamento indisponível */
  }
  listeners.forEach((listener) => listener())
}

export const authStore = {
  getUser: () => user,
  /** Há sessão se existe accessToken; se ele expirar, o api.ts renova com o refreshToken. */
  isAuthenticated: () => Boolean(tokenStorage.access),
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  /**
   * Primeira etapa do login. Retorna o desafio quando a conta tem verificação em duas
   * etapas (conclua com completeTwoFactor); senão, já deixa o usuário logado.
   */
  async login(
    payload: LoginRequest,
    captchaToken?: string,
  ): Promise<TwoFactorChallengeResponse | null> {
    const result = await authApi.login(payload, captchaToken)
    if ('twoFactorRequired' in result) return result
    setUser(result.user)
    return null
  },

  async completeTwoFactor(challengeToken: string, code: string) {
    const { user: me } = await authApi.loginTwoFactor(challengeToken, code)
    setUser(me)
  },

  async register(payload: RegisterRequest, captchaToken?: string) {
    const { user: me } = await authApi.register(payload, captchaToken)
    setUser(me)
  },

  /** Garante os dados do usuário (ex.: ao abrir o app com uma sessão salva). */
  async ensureUser() {
    if (!user) setUser(await userApi.me())
    return user
  },

  setUser,

  async logout() {
    // Antes de perder a sessão: este aparelho deixa de receber os avisos da conta.
    // Sem internet, sair não espera.
    await Promise.race([
      disablePush().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ])
    setUser(null)
    await authApi.logout()
  },

  /** Sessão expirada: limpa os dados locais (os tokens já foram limpos pelo api.ts). */
  clear() {
    disablePush(false).catch(() => undefined)
    tokenStorage.clear()
    setUser(null)
  },
}

export function useAuth() {
  const current = useSyncExternalStore(authStore.subscribe, authStore.getUser)
  return { user: current, setUser: authStore.setUser, logout: authStore.logout }
}
