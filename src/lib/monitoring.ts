/**
 * Monitoramento de erros com o Sentry.
 *
 * Só liga com VITE_SENTRY_DSN definido e fora do modo demonstração, então
 * desenvolvimento local, e2e e a demo não mandam nada. Não há tracing nem
 * replay: só erros, para caber no plano grátis e não gravar dados financeiros.
 */
import * as Sentry from '@sentry/react'
import { env } from '#/lib/env'

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined

export const monitoringEnabled = Boolean(dsn) && !env.useMocks

/** Tira query string e hash (tokens de redefinição de senha, convites etc.). */
function stripQuery(url: string | undefined): string | undefined {
  return url?.replace(/[?#].*$/, '')
}

export function initMonitoring() {
  if (!monitoringEnabled) return

  Sentry.init({
    dsn,
    environment:
      (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ??
      'production',
    // Nada de dados pessoais ou do corpo das requisições (dados financeiros/LGPD).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // Erros que não são bugs do Nummia: rede caindo, API acordando, extensões.
    ignoreErrors: [
      'Network Error',
      'Failed to fetch',
      'Load failed',
      'NetworkError when attempting to fetch resource',
      'ResizeObserver loop',
      /^canceled$/,
    ],
    denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//],
    beforeSend(event) {
      if (event.request) {
        event.request.url = stripQuery(event.request.url)
        delete event.request.query_string
        delete event.request.cookies
      }
      return event
    },
    beforeBreadcrumb(breadcrumb) {
      const data: Record<string, unknown> | undefined = breadcrumb.data
      if (data) {
        for (const key of ['url', 'from', 'to']) {
          if (typeof data[key] === 'string') {
            data[key] = stripQuery(data[key])
          }
        }
      }
      return breadcrumb
    },
  })
}

/** Registra um erro capturado por uma tela de erro (o router não deixa ele subir). */
export function reportError(error: unknown) {
  if (monitoringEnabled) Sentry.captureException(error)
}

/** Para o createRoot do React 19: erros não tratados na renderização. */
export const reactErrorHandler = monitoringEnabled
  ? Sentry.reactErrorHandler()
  : undefined
