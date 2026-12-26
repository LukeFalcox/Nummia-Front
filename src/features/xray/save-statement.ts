import { categoryApi, transactionApi } from '#/api/api'
import { takeSharedStatement } from '#/features/import/shared-statement'
import {
  DEFAULT_BANK,
  DEFAULT_CARD,
  ensureAccount,
} from '#/features/onboarding/default-account'
import { categorize } from './categorize'
import { normalize, readStatementFile } from './statement-parser'

/**
 * Conta recém-criada a partir do Raio-X: grava o extrato inteiro, com as mesmas
 * categorias que a pessoa acabou de ver. Devolve quantos lançamentos entraram e o mês do
 * mais recente, para o painel não abrir em um mês vazio.
 */
export async function saveXrayStatement(): Promise<{
  imported: number
  month: string
} | null> {
  const file = await takeSharedStatement()
  if (!file) return null
  const { kind } = await readStatementFile(file)
  const [account, categories] = await Promise.all([
    ensureAccount(kind === 'card' ? DEFAULT_CARD : DEFAULT_BANK),
    categoryApi.list(),
  ])
  const byName = new Map(
    categories.map((c) => [`${c.type}:${normalize(c.name)}`, c.id]),
  )
  const preview = await transactionApi.importPreview(account.id, file)
  const items = preview.items
    // Sem a conta que paga o cartão cadastrada, o pagamento da fatura não tem de onde vir.
    .filter((item) => !item.transfer && !item.duplicate)
    .map(({ date, description, amount, type, categoryId, ...item }) => ({
      date,
      description,
      amount,
      type,
      investmentName: item.investmentName,
      ownMoney: item.ownMoney || undefined,
      categoryId:
        type === 'EXPENSE'
          ? (byName.get(`EXPENSE:${normalize(categorize(description))}`) ??
            byName.get('EXPENSE:outras despesas') ??
            categoryId)
          : categoryId,
    }))
  if (items.length === 0) return null
  const { imported } = await transactionApi.importConfirm({
    accountId: account.id,
    items,
  })
  const last = items.map((i) => i.date).sort()[items.length - 1]
  return { imported, month: last.slice(0, 7) }
}
