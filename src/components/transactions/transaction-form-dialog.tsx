import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  accountApi,
  apiErrorMessage,
  apiFieldErrors,
  categoryApi,
  transactionApi,
} from '#/api/api'
import type {
  Account,
  Category,
  Transaction,
  TransactionType,
} from '#/api/types'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { Textarea } from '#/components/ui/textarea'
import { PersonField, personFrom } from '#/features/household/person-field'
import {
  DEFAULT_WALLET,
  ensureAccount,
} from '#/features/onboarding/default-account'
import {
  amountToInput,
  formatCurrency,
  formatDate,
  parseAmount,
  todayISO,
} from '#/lib/utils'

const INSTALLMENT_OPTIONS = [
  ...Array.from({ length: 24 }, (_, i) => i + 1),
  36,
  48,
]

/**
 * Formulário de criação/edição de movimentação.
 * - Ao trocar o tipo, recarrega as categorias daquele tipo.
 * - Transferência: sem categoria, com conta de destino.
 * - PUT substitui o registro inteiro, então todos os campos são sempre enviados.
 */
export function TransactionFormDialog({
  trigger,
  transaction,
  open: controlledOpen,
  onOpenChange,
  onSaved,
}: {
  trigger?: ReactNode
  transaction?: Transaction
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: () => void
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen

  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? 'EXPENSE',
  )
  const [accounts, setAccounts] = useState<Array<Account> | null>(null)
  const [categories, setCategories] = useState<Array<Category> | null>(null)
  const [recurring, setRecurring] = useState(transaction?.recurring ?? false)
  const [ownMoney, setOwnMoney] = useState(transaction?.ownMoney ?? false)
  const [installments, setInstallments] = useState(1)
  const [amountIsPerInstallment, setAmountIsPerInstallment] = useState(false)
  const [amountText, setAmountText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setType(transaction?.type ?? 'EXPENSE')
    setRecurring(transaction?.recurring ?? false)
    setOwnMoney(transaction?.ownMoney ?? false)
    setInstallments(1)
    setAmountIsPerInstallment(false)
    setAmountText(amountToInput(transaction?.amount))
    setError(null)
    setFieldErrors({})
    setAccounts(null)
    let current = true
    accountApi.list().then(
      (list) => current && setAccounts(list),
      (e: unknown) => current && setError(apiErrorMessage(e)),
    )
    return () => {
      current = false
    }
  }, [open, transaction])

  useEffect(() => {
    if (!open || type === 'TRANSFER') return
    setCategories(null)
    // Ao reabrir o diálogo, o tipo anterior ainda dispara uma busca antes de voltar
    // para o padrão: só a resposta do tipo atual pode preencher a lista.
    let current = true
    categoryApi.list(type).then(
      (list) => current && setCategories(list),
      (e: unknown) => current && setError(apiErrorMessage(e)),
    )
    return () => {
      current = false
    }
  }, [open, type])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const typed = parseAmount(form.get('amount'))
    if (!(typed > 0)) {
      setFieldErrors({ amount: 'Informe um valor maior que zero.' })
      return
    }
    const split = canSplit && installments > 1
    // O back-end recebe o valor total da compra e divide nas parcelas.
    const amount =
      split && amountIsPerInstallment
        ? Math.round(typed * installments * 100) / 100
        : typed
    const selectedAccountId = String(form.get('accountId'))
    const body = {
      type,
      amount,
      description: String(form.get('description')).trim(),
      date: String(form.get('date')),
      destinationAccountId:
        type === 'TRANSFER'
          ? String(form.get('destinationAccountId'))
          : undefined,
      categoryId:
        type === 'TRANSFER' ? undefined : String(form.get('categoryId')),
      notes: String(form.get('notes') ?? '').trim() || undefined,
      recurring: split ? false : recurring,
      installments: split ? installments : undefined,
      person: personFrom(form),
      // Sem mudança, não envia: o Nummia ainda pode sugerir.
      ownMoney:
        type !== 'TRANSFER' && ownMoney !== (transaction?.ownMoney ?? false)
          ? ownMoney
          : undefined,
    }
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      // Sem nenhuma conta cadastrada, a "Carteira" é criada junto com o lançamento.
      const accountId =
        selectedAccountId || (await ensureAccount(DEFAULT_WALLET)).id
      const request = { ...body, accountId }
      if (transaction) await transactionApi.update(transaction.id, request)
      else await transactionApi.create(request)
      setOpen(false)
      onSaved?.()
    } catch (err) {
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  // Parcelar só na criação de despesas.
  const canSplit = !transaction && type === 'EXPENSE'
  const split = canSplit && installments > 1
  const isInstallment = !!transaction?.installmentTotal
  const typedAmount = parseAmount(amountText)
  const preview =
    split && typedAmount > 0
      ? amountIsPerInstallment
        ? {
            each: typedAmount,
            total: Math.round(typedAmount * installments * 100) / 100,
          }
        : {
            each: Math.floor((typedAmount / installments) * 100) / 100,
            total: typedAmount,
          }
      : null

  // Só permite salvar quando as listas carregaram (evita enviar ids vazios).
  const ready =
    accounts !== null &&
    (type === 'TRANSFER' ? accounts.length > 1 : (categories?.length ?? 0) > 0)

  const accountOptions = (accounts ?? []).map((a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ))

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {transaction ? 'Editar movimentação' : 'Nova movimentação'}
          </DialogTitle>
          <DialogDescription>
            Registre uma receita, despesa ou transferência entre contas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Tabs
            value={type}
            onValueChange={(v) => setType(v as TransactionType)}
          >
            <TabsList className="w-full">
              <TabsTrigger value="EXPENSE">Despesa</TabsTrigger>
              <TabsTrigger value="INCOME">Receita</TabsTrigger>
              <TabsTrigger value="TRANSFER">Transferência</TabsTrigger>
            </TabsList>
          </Tabs>
          <Field
            label="Descrição"
            htmlFor="description"
            error={fieldErrors.description}
          >
            <Input
              id="description"
              name="description"
              required
              maxLength={120}
              defaultValue={transaction?.description}
              placeholder="Ex.: Supermercado"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={
                split
                  ? amountIsPerInstallment
                    ? 'Valor da parcela (R$)'
                    : 'Valor total (R$)'
                  : 'Valor (R$)'
              }
              htmlFor="amount"
              error={fieldErrors.amount}
            >
              <Input
                id="amount"
                name="amount"
                inputMode="decimal"
                required
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                placeholder="0,00"
              />
            </Field>
            <Field label="Data" htmlFor="date" error={fieldErrors.date}>
              <Input
                id="date"
                name="date"
                type="date"
                required
                defaultValue={transaction?.date ?? todayISO()}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={type === 'TRANSFER' ? 'Conta de origem' : 'Conta'}
              htmlFor="accountId"
              error={fieldErrors.accountId}
            >
              <NativeSelect
                id="accountId"
                name="accountId"
                required
                key={`acc-${accounts?.length ?? 0}`}
                defaultValue={transaction?.account.id}
              >
                {accounts?.length === 0 && type !== 'TRANSFER' && (
                  <option value="">
                    {DEFAULT_WALLET.name} (criada ao salvar)
                  </option>
                )}
                {accountOptions}
              </NativeSelect>
            </Field>
            {type === 'TRANSFER' ? (
              <Field
                label="Conta de destino"
                htmlFor="destinationAccountId"
                error={fieldErrors.destinationAccountId}
              >
                <NativeSelect
                  id="destinationAccountId"
                  name="destinationAccountId"
                  required
                  key={`dest-${accounts?.length ?? 0}`}
                  defaultValue={
                    transaction?.destinationAccount?.id ?? accounts?.at(1)?.id
                  }
                >
                  {accountOptions}
                </NativeSelect>
              </Field>
            ) : (
              <Field
                label="Categoria"
                htmlFor="categoryId"
                error={fieldErrors.categoryId}
              >
                <NativeSelect
                  id="categoryId"
                  name="categoryId"
                  required
                  key={`cat-${type}-${categories?.length ?? 0}`}
                  defaultValue={
                    transaction?.type === type
                      ? transaction.category?.id
                      : undefined
                  }
                >
                  {(categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </div>
          {canSplit && (
            <div className="grid gap-2 rounded-lg border p-3">
              <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                <Field label="Parcelas" htmlFor="installments">
                  <NativeSelect
                    id="installments"
                    value={String(installments)}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                  >
                    {INSTALLMENT_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'À vista' : `${n}x`}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {split && (
                  <div
                    className="flex gap-1 rounded-md bg-muted p-1 text-sm"
                    role="radiogroup"
                    aria-label="O valor digitado é"
                  >
                    {[
                      { per: false, label: 'Valor total' },
                      { per: true, label: 'Valor da parcela' },
                    ].map((o) => (
                      <button
                        key={o.label}
                        type="button"
                        role="radio"
                        aria-checked={amountIsPerInstallment === o.per}
                        onClick={() => setAmountIsPerInstallment(o.per)}
                        className={
                          'flex-1 rounded px-2 py-1 ' +
                          (amountIsPerInstallment === o.per
                            ? 'bg-background font-medium shadow-sm'
                            : 'text-muted-foreground')
                        }
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {preview
                  ? `${installments}x de ${formatCurrency(preview.each)} (total ${formatCurrency(preview.total)}). Uma parcela por mês a partir da data da compra, cada uma na sua fatura.`
                  : split
                    ? 'Uma parcela por mês a partir da data da compra, cada uma na sua fatura.'
                    : 'Comprou parcelado? Escolha o número de parcelas e o Nummia lança as futuras.'}
              </p>
            </div>
          )}
          {isInstallment && (
            <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              Parcela {transaction.installmentNumber} de{' '}
              {transaction.installmentTotal}. As mudanças valem só para esta
              parcela.
            </p>
          )}
          <PersonField id="person" item={transaction} />
          <Field
            label="Observações (opcional)"
            htmlFor="notes"
            error={fieldErrors.notes}
          >
            <Textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={500}
              defaultValue={transaction?.notes}
            />
          </Field>
          {!split && !isInstallment && (
            <div className="flex items-center gap-3">
              <Switch
                id="recurring"
                checked={recurring}
                onCheckedChange={setRecurring}
              />
              <Label
                htmlFor="recurring"
                className="flex flex-col items-start gap-0.5 font-normal"
              >
                Movimentação recorrente
                <span className="text-xs text-muted-foreground">
                  {transaction?.nextOccurrence
                    ? `Próximo lançamento automático em ${formatDate(transaction.nextOccurrence)}.`
                    : 'O Nummia lança sozinho todo mês, no mesmo dia.'}
                </span>
              </Label>
            </div>
          )}
          {type !== 'TRANSFER' && (
            <div className="flex items-center gap-3">
              <Switch
                id="ownMoney"
                checked={ownMoney}
                onCheckedChange={setOwnMoney}
              />
              <Label
                htmlFor="ownMoney"
                className="flex flex-col items-start gap-0.5 font-normal"
              >
                Deixar fora das receitas e despesas
                <span className="text-xs text-muted-foreground">
                  Para investimento, transferência para você ou crédito do
                  cartão. Receita na categoria Investimentos já fica fora. O
                  saldo da conta não muda.
                </span>
              </Label>
            </div>
          )}
          {type === 'TRANSFER' && accounts !== null && accounts.length < 2 && (
            <FormError message="Transferências precisam de pelo menos duas contas." />
          )}
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || !ready}>
              {submitting ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
