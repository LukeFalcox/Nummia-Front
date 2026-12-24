/**
 * Relatório aberto pelo link do e-mail sem estar logado: guardamos o caminho para voltar a ele
 * depois do login. Vale só para esta aba.
 */
const KEY = 'nummia.pendingReport'

export function savePendingReport(path: string) {
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    // sem sessionStorage: a pessoa abre o link de novo depois de entrar
  }
}

/** Mês ("yyyy-MM") do relatório pendente; vazio quando o link não trazia mês. */
export function takePendingReport(): { mes?: string } | null {
  try {
    const path = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    if (!path?.startsWith('/relatorios')) return null
    const mes = new URLSearchParams(path.split('?')[1]).get('mes')
    return mes ? { mes } : {}
  } catch {
    return null
  }
}
