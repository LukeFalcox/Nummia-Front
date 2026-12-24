import { reportError } from '#/lib/monitoring'

/**
 * O código do PDF só é baixado no clique. Se o site foi publicado de novo com a página aberta,
 * o arquivo antigo não existe mais (o Cloudflare responde HTML no lugar) e o clique falharia:
 * nesse caso a página recarrega e o download continua sozinho, uma única vez.
 */
const KEY = 'nummia.pendingPdf'

declare global {
  interface Window {
    /** Recuperação do index.html, quando existe: troca arquivos errados no cache e recarrega. */
    nummiaRecover?: () => Promise<void>
  }
}

/** `null` quando o arquivo não carregou. */
export async function loadReportPdf() {
  try {
    return (await import('./report-pdf')).reportPdf
  } catch (error) {
    reportError(error)
    return null
  }
}

/** `false` quando não dá para guardar: recarregar perderia o pedido. */
export function savePendingPdf(month: string) {
  try {
    sessionStorage.setItem(KEY, month)
    return true
  } catch {
    return false
  }
}

export function takePendingPdf(month: string) {
  try {
    const pending = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return pending === month
  } catch {
    return false
  }
}

export function reloadApp() {
  if (window.nummiaRecover) void window.nummiaRecover()
  else location.reload()
}
