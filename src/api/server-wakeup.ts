/**
 * NUMMIA — "acorda" a API antes de requisições importantes.
 *
 * A API roda no plano Free do Render, que hiberna o serviço depois de ~15 min sem
 * tráfego. A primeira requisição depois disso leva de 30 s a 2 min (cold start) e,
 * nesse meio-tempo, o Render pode segurar a conexão ou responder 502/503 sem CORS.
 * Para o navegador isso aparece como "falha de rede", e o formulário mostrava
 * "Não foi possível conectar ao servidor".
 *
 * `wakeServer()` consulta /actuator/health em ciclos curtos até a API responder
 * (ou até `MAX_WAIT_MS`). As telas de login/cadastro chamam ao abrir, e os envios
 * de formulário com Turnstile esperam por ela antes de mandar o token, que só vale
 * para uma requisição.
 */
import { useSyncExternalStore } from 'react'
import { env } from '#/lib/env'

/** Tempo máximo esperando a API acordar. */
const MAX_WAIT_MS = 120_000
/** Limite de cada tentativa de health check. */
const ATTEMPT_TIMEOUT_MS = 15_000
/** Pausa entre tentativas que falharam rápido. */
const RETRY_DELAY_MS = 3_000
/** Depois disso, a tela mostra o aviso "o servidor está iniciando". */
const SLOW_AFTER_MS = 2_500
/** Uma resposta recente da API dispensa novo health check. */
const FRESH_MS = 5 * 60_000

type State = { waking: boolean; slow: boolean }

let state: State = { waking: false, slow: false }
let lastOkAt = 0
let pending: Promise<boolean> | null = null
const listeners = new Set<() => void>()

function setState(next: State) {
  state = next
  listeners.forEach((listener) => listener())
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function healthOnce(): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
  try {
    const res = await fetch(`${env.apiUrl}/actuator/health`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

async function poll(): Promise<boolean> {
  const deadline = Date.now() + MAX_WAIT_MS
  const slowTimer = setTimeout(
    () => setState({ waking: true, slow: true }),
    SLOW_AFTER_MS,
  )
  setState({ waking: true, slow: false })
  try {
    while (Date.now() < deadline) {
      const started = Date.now()
      if (await healthOnce()) {
        markServerReachable()
        return true
      }
      const elapsed = Date.now() - started
      if (elapsed < RETRY_DELAY_MS) await sleep(RETRY_DELAY_MS - elapsed)
    }
    return false
  } finally {
    clearTimeout(slowTimer)
    setState({ waking: false, slow: false })
  }
}

/** Registra que a API respondeu (qualquer resposta HTTP vinda dela). */
export function markServerReachable() {
  lastOkAt = Date.now()
}

/** Esquece a última resposta (ex.: uma requisição acabou de falhar por rede). */
export function markServerUnreachable() {
  lastOkAt = 0
}

/**
 * Garante que a API está acordada. Resolve `true` quando ela responde e `false`
 * se não responder dentro de `MAX_WAIT_MS`. Chamadas simultâneas compartilham a
 * mesma espera. No modo demonstração resolve na hora.
 */
export function wakeServer(): Promise<boolean> {
  if (env.useMocks) return Promise.resolve(true)
  if (Date.now() - lastOkAt < FRESH_MS) return Promise.resolve(true)
  pending ??= poll().finally(() => {
    pending = null
  })
  return pending
}

/** `true` enquanto a API está demorando para acordar (para mostrar um aviso). */
export function useServerWaking(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state.slow,
    () => false,
  )
}
