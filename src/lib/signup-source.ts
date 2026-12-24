import type { SignupSource } from '#/api/types'

/**
 * Origem do visitante (primeiro acesso): parâmetros UTM da URL e o domínio que o trouxe.
 * Fica no navegador por até 30 dias e vai junto com o cadastro, para sabermos quais
 * divulgações (Instagram, LinkedIn...) trazem usuários.
 */
const KEY = 'nummia.signupSource'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

interface Stored {
  at: number
  source: SignupSource
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as Stored
    if (Date.now() - stored.at > MAX_AGE_MS) {
      localStorage.removeItem(KEY)
      return null
    }
    return stored
  } catch {
    return null
  }
}

function externalReferrer(): string | undefined {
  try {
    if (!document.referrer) return undefined
    const host = new URL(document.referrer).hostname.replace(/^www\./, '')
    const own = location.hostname.replace(/^www\./, '')
    return host && host !== own ? host : undefined
  } catch {
    return undefined
  }
}

/** Chamar ao abrir o site. Guarda só o primeiro acesso com origem conhecida. */
export function captureSignupSource() {
  if (typeof window === 'undefined' || read()) return
  const params = new URLSearchParams(location.search)
  const value = (name: string) => params.get(name)?.trim() || undefined
  const source: SignupSource = {
    source: value('utm_source'),
    medium: value('utm_medium'),
    campaign: value('utm_campaign'),
    content: value('utm_content'),
    referrer: externalReferrer(),
  }
  if (!source.source && !source.referrer) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), source }))
  } catch {
    // Armazenamento indisponível (modo privado): segue sem origem.
  }
}

/**
 * Marca que o cadastro veio de um recurso do site (ex.: o Raio-X), sem apagar o canal
 * que trouxe a pessoa.
 */
export function markSignupFeature(feature: string) {
  const source = read()?.source
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        at: Date.now(),
        source: {
          ...source,
          source: source?.source ?? (source?.referrer ? undefined : feature),
          content: source?.content ?? feature,
        },
      } satisfies Stored),
    )
  } catch {
    // Armazenamento indisponível (modo privado): segue sem origem.
  }
}

export function getSignupSource(): SignupSource | undefined {
  return read()?.source
}

export function clearSignupSource() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignora
  }
}
