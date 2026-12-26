/**
 * Link de e-mail aberto sem estar logado: guardamos o caminho para voltar a ele depois do login.
 * Vale só para esta aba.
 */
const KEY = 'nummia.pendingLink'
const PATHS = ['/relatorios', '/investimentos']

export function savePendingLink(path: string) {
  if (!PATHS.includes(path.split('?')[0])) return
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    // sem sessionStorage: a pessoa abre o link de novo depois de entrar
  }
}

/** Destino do link pendente; só passa adiante os parâmetros que as telas conhecem. */
export function takePendingLink() {
  try {
    const path = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    if (!path) return null
    const [pathname, query] = path.split('?')
    const params = new URLSearchParams(query)
    if (pathname === '/investimentos')
      return {
        to: '/investimentos' as const,
        search:
          params.get('importar') === 'b3' ? { importar: 'b3' as const } : {},
      }
    const mes = params.get('mes')
    return { to: '/relatorios' as const, search: mes ? { mes } : {} }
  } catch {
    return null
  }
}
