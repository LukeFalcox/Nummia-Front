/**
 * Convite da conta família aberto sem estar logado: guardamos o caminho para voltar a ele
 * depois do login ou do cadastro.
 */
const KEY = 'nummia.pendingInvite'

export function savePendingInvite(path: string) {
  try {
    localStorage.setItem(KEY, path)
  } catch {
    // sem localStorage: a pessoa abre o link de novo depois de entrar
  }
}

export function takePendingInvite(): string | null {
  try {
    const path = localStorage.getItem(KEY)
    localStorage.removeItem(KEY)
    return path && path.startsWith('/convite/') ? path : null
  } catch {
    return null
  }
}

export function hasPendingInvite() {
  try {
    return !!localStorage.getItem(KEY)
  } catch {
    return false
  }
}
