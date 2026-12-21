import { env } from '#/lib/env'
import type { ConnectToken } from '#/api/types'

/**
 * Abre o widget Pluggy Connect (Open Finance) e devolve o id do item conectado,
 * ou null se a pessoa fechar sem conectar. O SDK só é baixado quando o botão é
 * usado, para não pesar no restante do app.
 *
 * No modo demonstração não há Pluggy: a conexão é simulada.
 */
export async function openPluggyConnect(
  token: ConnectToken,
): Promise<string | null> {
  if (env.useMocks) {
    await new Promise((resolve) => setTimeout(resolve, 600))
    return token.updateItemId ?? `demo-item-${crypto.randomUUID()}`
  }
  const { PluggyConnect } = await import('pluggy-connect-sdk')
  return new Promise<string | null>((resolve, reject) => {
    let itemId: string | null = null
    let failure: string | null = null
    const widget = new PluggyConnect({
      connectToken: token.accessToken,
      includeSandbox: token.includeSandbox,
      updateItem: token.updateItemId,
      // Só investimentos: corretoras, bancos e previdência que expõem esse produto.
      products: ['INVESTMENTS'] as never,
      language: 'pt',
      onSuccess: ({ item }) => {
        itemId = (item as { id: string }).id
      },
      onError: ({ message }) => {
        failure = message
      },
      onClose: () => {
        void widget.destroy().catch(() => undefined)
        if (itemId) resolve(itemId)
        else if (failure) reject(new Error(failure))
        else resolve(null)
      },
    })
    widget.init().catch(reject)
  })
}
