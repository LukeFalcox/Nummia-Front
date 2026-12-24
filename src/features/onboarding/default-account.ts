import { accountApi } from '#/api/api'
import type { Account, AccountRequest } from '#/api/types'

/** Conta criada sozinha para quem lança um gasto sem ter cadastrado nenhuma. */
export const DEFAULT_WALLET = {
  name: 'Carteira',
  type: 'WALLET',
} satisfies AccountRequest

/** Conta criada sozinha para quem importa um extrato sem ter cadastrado nenhuma. */
export const DEFAULT_BANK = {
  name: 'Conta bancária',
  type: 'CHECKING',
} satisfies AccountRequest

/** O mesmo, quando o arquivo é a fatura do cartão. */
export const DEFAULT_CARD = {
  name: 'Cartão de crédito',
  type: 'CREDIT_CARD',
} satisfies AccountRequest

/**
 * Devolve a primeira conta ativa ou cria a conta padrão, para que ninguém precise
 * passar por "Contas e cartões" antes do primeiro lançamento.
 */
export async function ensureAccount(
  fallback: AccountRequest,
): Promise<Account> {
  const all = await accountApi.list(true)
  const active = all.find((a) => !a.archived)
  if (active) return active
  // O nome é único por usuário, contando as contas arquivadas.
  const taken = new Set(all.map((a) => a.name.toLowerCase()))
  let name = fallback.name
  for (let n = 2; taken.has(name.toLowerCase()); n++)
    name = `${fallback.name} ${n}`
  return accountApi.create({ ...fallback, name, initialBalance: 0 })
}
