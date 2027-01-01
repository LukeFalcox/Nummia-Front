import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { FileUp, Upload } from 'lucide-react'
import {
  accountApi,
  apiErrorMessage,
  categoryApi,
  isPlanLimitError,
  transactionApi,
} from '#/api/api'
import type { Account, Category, ImportPreviewItem } from '#/api/types'
import { Field, FormError } from '#/components/form'
import { Badge } from '#/components/ui/badge'
import { longAmountClass } from '#/components/money'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { detectPlatform } from '#/features/install/install-app'
import { usePeople } from '#/features/household/people'
import { PersonField } from '#/features/household/person-field'
import {
  DEFAULT_BANK,
  ensureAccount,
} from '#/features/onboarding/default-account'
import { cn, formatCurrency, formatDate } from '#/lib/utils'

interface Row extends ImportPreviewItem {
  key: number
  selected: boolean
  /** Aplicação já lançada na conta: só atualiza o investimento, sem novo lançamento. */
  investmentOnly: boolean
  /** O Nummia reconheceu dinheiro próprio; ownMoney guarda a escolha da pessoa. */
  ownMoneyFound: boolean
}

/** Categoria ou conta da transferência escolhida; vazio = falta escolher. */
function destination(r: Row): string {
  if (r.transferAccountId) return `${TRANSFER}${r.transferAccountId}`
  return r.transfer ? '' : (r.categoryId ?? '')
}

const TRANSFER = 'transfer:'

/**
 * Importação de extrato (OFX ou CSV) em duas etapas: escolher a conta e o arquivo, depois
 * revisar os lançamentos (categoria e quais importar) antes de gravar.
 */
export function ImportStatementDialog({
  open,
  sharedFile = null,
  onOpenChange,
  onImported,
}: {
  open: boolean
  /** Extrato que já chegou pelo botão Compartilhar do Android. */
  sharedFile?: File | null
  onOpenChange: (open: boolean) => void
  /** investmentsUpdated: aplicações já lançadas que só atualizaram a aba Investimentos. */
  onImported: (count: number, investmentsUpdated?: number) => void
}) {
  const [accounts, setAccounts] = useState<Array<Account>>([])
  const [categories, setCategories] = useState<Array<Category>>([])
  const [accountsLoaded, setAccountsLoaded] = useState(false)
  const [accountId, setAccountId] = useState('')
  const people = usePeople()
  /** Vazio = de quem é a conta escolhida. */
  const [chosenPerson, setChosenPerson] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [rows, setRows] = useState<Array<Row> | null>(null)
  const [skipped, setSkipped] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setRows(null)
    setFile(sharedFile)
    setChosenPerson('')
    setError(null)
    Promise.all([accountApi.list(), categoryApi.list()])
      .then(([acc, cats]) => {
        setAccounts(acc)
        setAccountsLoaded(true)
        setCategories(cats.filter((c) => !c.archived))
        setAccountId((current) => current || acc[0]?.id || '')
      })
      .catch((err: unknown) => setError(apiErrorMessage(err)))
  }, [open, sharedFile])

  const accountPerson = accounts.find((a) => a.id === accountId)?.personId
  const person =
    chosenPerson ||
    (people.find((p) => p.id === accountPerson) ?? people.at(0))?.id

  async function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || !accountsLoaded) return
    if (accountId) return readStatement(accountId, file)
    // Sem nenhuma conta cadastrada, cria a conta que vai receber o extrato.
    setBusy(true)
    setError(null)
    try {
      const created = await ensureAccount(DEFAULT_BANK)
      setAccounts([created])
      setAccountId(created.id)
      await readStatement(created.id, file)
    } catch (err) {
      setError(apiErrorMessage(err))
      setBusy(false)
    }
  }

  // eslint-disable-next-line no-shadow -- a conta pode ter acabado de ser criada, fora do estado
  async function readStatement(accountId: string, file: File) {
    setBusy(true)
    setError(null)
    try {
      const preview = await transactionApi.importPreview(accountId, file)
      const canTransfer = accounts.some((a) => a.id !== accountId)
      setRows(
        preview.items.map((item, key) => ({
          ...item,
          key,
          // Pagamento de fatura sem outra conta cadastrada não tem de onde vir.
          // Aplicação já lançada: vem marcada só para atualizar o investimento.
          selected:
            (!item.duplicate || !!item.investmentName) &&
            (!item.transfer || canTransfer),
          investmentOnly: item.duplicate && !!item.investmentName,
          ownMoneyFound: !!item.ownMoney,
        })),
      )
      setSkipped(preview.skipped)
    } catch (err) {
      // Limite do plano Grátis: a oferta do Premium abre no lugar desta janela.
      if (isPlanLimitError(err)) return onOpenChange(false)
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const selected = useMemo(() => rows?.filter((r) => r.selected) ?? [], [rows])
  const missingCategory = selected.some(
    (r) => !r.investmentOnly && !destination(r),
  )
  const otherAccounts = accounts.filter((a) => a.id !== accountId)
  const payments = rows?.filter((r) => r.transfer).length ?? 0
  const investmentMoves =
    rows?.filter((r) => r.selected && r.investmentName).length ?? 0

  async function handleImport() {
    if (!rows || selected.length === 0 || missingCategory) return
    setBusy(true)
    setError(null)
    try {
      const result = await transactionApi.importConfirm({
        accountId,
        person,
        items: selected.map((r) => ({
          date: r.date,
          description: r.description,
          amount: r.amount,
          type: r.type,
          ...(r.investmentOnly
            ? { investmentName: r.investmentName, investmentOnly: true }
            : r.transferAccountId
              ? { transferAccountId: r.transferAccountId }
              : {
                  categoryId: r.categoryId,
                  investmentName: r.investmentName,
                  ...(r.ownMoneyFound && { ownMoney: !!r.ownMoney }),
                }),
        })),
      })
      onOpenChange(false)
      onImported(result.imported, result.investmentsUpdated)
    } catch (err) {
      if (isPlanLimitError(err)) return onOpenChange(false)
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((current) =>
      current
        ? current.map((r) => (r.key === key ? { ...r, ...patch } : r))
        : current,
    )
  }

  function toggleAll(value: boolean) {
    setRows((current) =>
      current ? current.map((r) => ({ ...r, selected: value })) : current,
    )
  }

  const duplicates = rows?.filter((r) => r.duplicate).length ?? 0
  const total = selected.reduce(
    (sum, r) => sum + (r.type === 'INCOME' ? r.amount : -r.amount),
    0,
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(rows && 'sm:max-w-4xl')}>
        <DialogHeader>
          <DialogTitle>Importar extrato</DialogTitle>
          <DialogDescription>
            {rows
              ? 'Confira os lançamentos e as categorias antes de importar.'
              : sharedFile
                ? 'Recebemos o seu extrato. Escolha a conta e confira os lançamentos: nada é gravado antes da sua revisão.'
                : 'Baixe o extrato no app ou site do seu banco em OFX ou CSV e envie aqui. Nenhum lançamento é gravado antes da sua revisão.'}
          </DialogDescription>
        </DialogHeader>

        {!rows ? (
          <form
            id="import-form"
            onSubmit={handlePreview}
            className="grid gap-4"
          >
            <Field label="Conta" htmlFor="import-account">
              <NativeSelect
                id="import-account"
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value)
                  setChosenPerson('')
                }}
              >
                {accounts.length === 0 && (
                  <option value="">
                    {DEFAULT_BANK.name} (criada ao ler o extrato)
                  </option>
                )}
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <PersonField
              id="import-person"
              value={person}
              onChange={setChosenPerson}
              hint="Vale para todos os lançamentos do arquivo. Depois dá para trocar um por um."
            />
            <Field
              label="Arquivo do extrato"
              htmlFor="import-file"
              hint={
                sharedFile
                  ? undefined
                  : detectPlatform() === 'android'
                    ? 'OFX ou CSV, até 2 MB. Com o app do Nummia instalado, dá para enviar direto pelo botão Compartilhar do banco.'
                    : 'OFX ou CSV, até 2 MB.'
              }
            >
              {sharedFile ? (
                <p
                  id="import-file"
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <FileUp className="size-4 shrink-0 text-primary" />
                  <span className="truncate">{sharedFile.name}</span>
                </p>
              ) : (
                <Input
                  id="import-file"
                  type="file"
                  accept=".ofx,.csv,.txt,text/csv,application/x-ofx"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              )}
            </Field>
            <FormError message={error} />
          </form>
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="text-muted-foreground">
                {rows.length} lançamento{rows.length === 1 ? '' : 's'} no
                arquivo
                {duplicates > 0 &&
                  ` · ${duplicates} já cadastrado${duplicates === 1 ? '' : 's'} (desmarcado${duplicates === 1 ? '' : 's'})`}
                {skipped > 0 &&
                  ` · ${skipped} linha${skipped === 1 ? '' : 's'} ignorada${skipped === 1 ? '' : 's'}`}
              </p>
              <div className="flex flex-wrap gap-1 max-sm:-ml-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleAll(true)}
                >
                  Marcar todos
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleAll(false)}
                >
                  Desmarcar todos
                </Button>
              </div>
            </div>
            <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
              {/* No celular cada lançamento vira um bloco, para o valor não ficar cortado. */}
              <table className="w-full text-sm max-sm:block">
                <thead className="max-sm:hidden sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 p-2" />
                    <th className="p-2 font-medium">Data</th>
                    <th className="p-2 font-medium">Descrição</th>
                    <th className="p-2 font-medium">Categoria</th>
                    <th className="p-2 text-right font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y max-sm:block">
                  {rows.map((r) => (
                    <tr
                      key={r.key}
                      className={cn(
                        'max-sm:grid max-sm:grid-cols-[2rem_1fr_auto] max-sm:p-1',
                        !r.selected && 'text-muted-foreground',
                      )}
                    >
                      <td className="p-2 text-center max-sm:order-1">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          aria-label={`Importar ${r.description}`}
                          checked={r.selected}
                          onChange={(e) =>
                            update(r.key, { selected: e.target.checked })
                          }
                        />
                      </td>
                      <td className="p-2 whitespace-nowrap tabular-nums max-sm:order-4 max-sm:col-span-2 max-sm:col-start-2 max-sm:self-center max-sm:text-xs max-sm:text-muted-foreground">
                        {formatDate(r.date)}
                      </td>
                      <td className="p-2 wrap-anywhere max-sm:order-2 max-sm:min-w-0">
                        <span className="line-clamp-2">{r.description}</span>
                        {r.duplicate && (
                          <Badge
                            variant="secondary"
                            className="mt-1 max-sm:shrink max-sm:whitespace-normal"
                          >
                            Já cadastrado
                          </Badge>
                        )}
                        {r.existing && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {r.duplicate
                              ? `É “${r.existing.description}”, lançado em ${formatDate(r.existing.date)}.`
                              : `Pode ser “${r.existing.description}”, lançado em ${formatDate(r.existing.date)} com o mesmo valor. Se for, desmarque.`}
                          </p>
                        )}
                        {r.transfer && (
                          <Badge
                            variant="outline"
                            className="mt-1 max-sm:shrink max-sm:whitespace-normal"
                          >
                            Pagamento de fatura
                          </Badge>
                        )}
                        {r.investmentName && !r.transferAccountId && (
                          <Badge
                            variant="income"
                            className="mt-1 max-sm:shrink max-sm:whitespace-normal"
                          >
                            {r.type === 'EXPENSE' ? 'Aplica em' : 'Resgata de'}{' '}
                            {r.investmentName}
                          </Badge>
                        )}
                        {r.ownMoneyFound &&
                          !r.transferAccountId &&
                          !r.investmentOnly && (
                            <label className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                              <input
                                type="checkbox"
                                className="mt-0.5 size-3.5 shrink-0 accent-primary"
                                aria-label={`${r.description} fica fora dos totais`}
                                disabled={!r.selected}
                                checked={!!r.ownMoney}
                                onChange={(e) =>
                                  update(r.key, { ownMoney: e.target.checked })
                                }
                              />
                              Fora dos totais: não conta como{' '}
                              {r.type === 'EXPENSE' ? 'despesa' : 'receita'}
                            </label>
                          )}
                        {r.investmentOnly && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Já está na conta: só atualiza o investimento, sem
                            lançar de novo.
                          </p>
                        )}
                      </td>
                      <td className="min-w-40 p-2 max-sm:order-5 max-sm:col-span-2 max-sm:col-start-2 max-sm:pt-0">
                        <NativeSelect
                          aria-label={`Categoria de ${r.description}`}
                          value={destination(r)}
                          disabled={!r.selected || r.investmentOnly}
                          onChange={(e) =>
                            update(
                              r.key,
                              e.target.value.startsWith(TRANSFER)
                                ? {
                                    transferAccountId: e.target.value.slice(
                                      TRANSFER.length,
                                    ),
                                  }
                                : {
                                    transferAccountId: undefined,
                                    // sem escolha, um pagamento continua pendente
                                    transfer: r.transfer && !e.target.value,
                                    categoryId: e.target.value || undefined,
                                  },
                            )
                          }
                        >
                          <option value="">Escolha…</option>
                          {categories
                            .filter((c) => c.type === r.type)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          {otherAccounts.length > 0 && (
                            <optgroup
                              label={
                                r.type === 'INCOME'
                                  ? 'Transferência vinda de'
                                  : 'Transferência para'
                              }
                            >
                              {otherAccounts.map((a) => (
                                <option key={a.id} value={TRANSFER + a.id}>
                                  {r.type === 'INCOME' ? 'De' : 'Para'} {a.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </NativeSelect>
                      </td>
                      <td
                        className={cn(
                          'p-2 text-right font-medium whitespace-nowrap tabular-nums max-sm:order-3',
                          longAmountClass(r.amount),
                          r.selected &&
                            (r.type === 'INCOME'
                              ? 'text-income'
                              : 'text-expense'),
                        )}
                      >
                        {r.type === 'INCOME' ? '+' : '−'}
                        {formatCurrency(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {investmentMoves > 0 && (
              <p className="text-sm text-muted-foreground">
                Aplicações e resgates também atualizam o saldo do investimento
                na aba Investimentos. Os rendimentos não aparecem no extrato:
                corrija o saldo lá quando quiser.
              </p>
            )}
            {payments > 0 && (
              <p className="text-sm text-muted-foreground">
                {otherAccounts.length > 0
                  ? 'Pagamentos de fatura entram como transferência entre a conta e o cartão, para o gasto não contar duas vezes.'
                  : 'O pagamento da fatura ficou desmarcado: não é uma receita. Cadastre a conta que paga o cartão para importá-lo como transferência.'}
              </p>
            )}
            {missingCategory && (
              <p className="text-sm text-expense">
                Escolha a categoria ou a conta de todos os lançamentos marcados.
              </p>
            )}
            <FormError message={error} />
          </div>
        )}

        <DialogFooter className="items-center">
          {rows ? (
            <>
              <p className="mr-auto text-sm text-muted-foreground">
                {selected.length} selecionado{selected.length === 1 ? '' : 's'}{' '}
                · saldo {formatCurrency(total)}
              </p>
              <Button variant="outline" onClick={() => setRows(null)}>
                Voltar
              </Button>
              <Button
                onClick={() => void handleImport()}
                disabled={busy || selected.length === 0 || missingCategory}
              >
                <Upload />
                {busy
                  ? 'Importando…'
                  : `Importar ${selected.length} lançamento${selected.length === 1 ? '' : 's'}`}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                form="import-form"
                disabled={busy || !file || !accountsLoaded}
              >
                <FileUp /> {busy ? 'Lendo…' : 'Ler extrato'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
