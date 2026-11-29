import { useCallback, useEffect, useRef, useState } from 'react'
import { turnstileSiteKey } from '#/lib/env'

/** API global carregada pelo script da Cloudflare (render explícito). */
interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      action?: string
      language?: string
      theme?: 'auto' | 'light' | 'dark'
      callback?: (token: string) => void
      'expired-callback'?: () => void
      'error-callback'?: () => void
    },
  ) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let scriptPromise: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error())
    script.onerror = () => {
      scriptPromise = null
      script.remove()
      reject(new Error('Falha ao carregar o Turnstile'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

/**
 * Widget do Cloudflare Turnstile. O token vale para uma única requisição: chame
 * `reset()` depois de cada envio do formulário, com sucesso ou erro.
 *
 * Sem `VITE_TURNSTILE_SITE_KEY`, fica desativado (`ready` sempre true, sem widget).
 */
export function useTurnstile(action: 'login' | 'register' | 'forgot-password') {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!turnstileSiteKey) return
    let cancelled = false
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return
        widgetId.current = turnstile.render(containerRef.current, {
          sitekey: turnstileSiteKey!,
          action,
          language: 'pt-br',
          theme: 'auto',
          callback: (value) => {
            setFailed(false)
            setToken(value)
          },
          'expired-callback': () => setToken(null),
          'error-callback': () => {
            setToken(null)
            setFailed(true)
          },
        })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      if (widgetId.current) window.turnstile?.remove(widgetId.current)
      widgetId.current = null
    }
  }, [action])

  const reset = useCallback(() => {
    setToken(null)
    if (widgetId.current) window.turnstile?.reset(widgetId.current)
  }, [])

  const widget = turnstileSiteKey ? (
    <div className="grid gap-1">
      <div ref={containerRef} className="min-h-[65px]" />
      {failed && (
        <p className="text-xs text-destructive">
          Não foi possível carregar a verificação anti-robô. Desative
          bloqueadores de conteúdo para este site e recarregue a página.
        </p>
      )}
    </div>
  ) : null

  return {
    /** Token para o cabeçalho X-Turnstile-Token (undefined se desativado). */
    token: token ?? undefined,
    /** Pode enviar o formulário: verificação concluída ou desativada. */
    ready: !turnstileSiteKey || token !== null,
    reset,
    widget,
  }
}
