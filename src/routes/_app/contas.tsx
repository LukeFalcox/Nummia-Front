import { useEffect, useState } from 'react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  CircleEllipsis,
  CreditCard,
  Landmark,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  accountApi,
  apiErrorMessage,
  apiErrorStatus,
  apiFieldErrors,
  billApi,
  isPlanLimitError,
} from '#/api/api'
import type {
  Account,
  AccountRequest,
  AccountType,
  CardSummary,
} from '#/api/types'
import { ColorPicker, Field, FormError } from '#/components/form'
import { StatPanel } from '#/components/stat-panel'
import { PageHeader } from '#/components/layout/page-header'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { FitValue } from '#/components/money'
import { MonthPicker } from '#/components/month-picker'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { Progress } from '#/components/ui/progress'
import { Skeleton } from '#/components/ui/skeleton'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { BankFeedsCard } from '#/features/accounts/bank-feeds'
import { BillsTab, billsKey } from '#/features/accounts/bills-tab'
import type { BillDialogState } from '#/features/accounts/bills-tab'
import { InvoiceDialog } from '#/features/accounts/invoice-dialog'
import { personLabel, usePersonFilter } from '#/features/household/people'
import { PersonField, personFrom } from '#/features/household/person-field'
import { PersonFilter } from '#/features/household/person-filter'
import { useAsync } from '#/hooks/use-async'
import {
  amountToInput,
  cn,
  colorPalette,
  formatCurrency,
  formatDate,
  parseAmount,
  todayISO,
  toYearMonth,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/contas')({
  // A subaba fica no endereço: /contas?aba=a-pagar
  validateSearch: (search: Record<string, unknown>): { aba?: 'a-pagar' } =>
    search.aba === 'a-pagar' ? { aba: 'a-pagar' } : {},
  component: AccountsPage,
})

const accountTypes: Record<AccountType, { label: string; icon: LucideIcon }> = {
  CHECKING: { label: 'Conta corrente', icon: Landmark },
  SAVINGS: { label: 'Poupança', icon: PiggyBank },
  WALLET: { label: 'Carteira', icon: Wallet },
  CREDIT_CARD: { label: 'Cartão de crédito', icon: CreditCard },
  INVESTMENT: { label: 'Investimento', icon: TrendingUp },
  OTHER: { label: 'Outro', icon: CircleEllipsis },
}

/** Situação do cartão. Sem o resumo da API, o saldo negativo é a fatura em aberto. */
function cardOf(a: Account): CardSummary | undefined {
  if (a.type !== 'CREDIT_CARD') return undefined
  const debt = Math.max(0, -a.currentBalance)
  return (
    a.card ?? {
      openInvoice: debt,
      closedInvoice: 0,
      committed: debt,
      availableLimit:
        a.creditLimit === undefined
          ? undefined
          : Math.max(0, a.creditLimit - debt),
    }
  )
}

/** Monta o corpo completo do PUT (substitui o registro inteiro) a partir da conta atual. */
function toRequest(
  a: Account,
  overrides: Partial<AccountRequest> = {},
): AccountRequest {
  return {
    name: a.name,
    type: a.type,
    institution: a.institution,
    initialBalance: a.initialBalance,
    creditLimit: a.creditLimit,
    color: a.color,
    archived: a.archived,
    closingDay: a.closingDay,
    dueDay: a.dueDay,
    ...overrides,
  }
}

function AccountCard({
  account,
  owner,
  onEdit,
  onArchive,
  onRemove,
  onInvoices,
}: {
  account: Account
  /** De quem é, na conta família. */
  owner?: string
  onEdit: () => void
  onArchive: () => void
  onRemove: () => void
  onInvoices: () => void
}) {
  const { label, icon: Icon } = accountTypes[account.type]
  const isCard = account.type === 'CREDIT_CARD'
  const card = cardOf(account)
  const closed = card?.closedInvoice ?? 0
  const color = account.color ?? 'var(--primary)'
  return (
    <Card className={cn('gap-4', account.archived && 'opacity-60')}>
      <CardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: `color-mix(in oklch, ${color} 15%, transparent)`,
              color,
            }}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <span className="truncate leading-tight">{account.name}</span>
              {account.archived && <Badge variant="outline">Arquivada</Badge>}
            </CardTitle>
            <CardDescription className="truncate">
              {[
                owner,
                account.institution,
                // O título da seção já diz que é cartão de crédito.
                !(isCard && account.institution) && label,
              ]
                .filter(Boolean)
                .join(' · ')}
            </CardDescription>
          </div>
        </div>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Ações de ${account.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isCard && (
                <DropdownMenuItem onSelect={onInvoices}>
                  <ReceiptText /> Ver faturas
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onArchive}>
                {account.archived ? <ArchiveRestore /> : <Archive />}
                {account.archived ? 'Desarquivar' : 'Arquivar'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                <Trash2 /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <p className="text-xs text-muted-foreground">
            {card
              ? `Fatura aberta${card.openDueDate ? ` · vence em ${formatDate(card.openDueDate)}` : ''}`
              : 'Saldo atual'}
          </p>
          <FitValue
            textClassName={cn(
              !isCard && account.currentBalance < 0 && 'text-expense',
            )}
          >
            {formatCurrency(card ? card.openInvoice : account.currentBalance)}
          </FitValue>
        </div>
        {card && closed > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-md bg-expense/10 px-3 py-2 text-sm">
            <span>
              Fatura fechada a pagar
              {card.closedDueDate && (
                <span className="block text-xs text-muted-foreground">
                  {card.closedDueDate < todayISO() ? 'venceu' : 'vence'} em{' '}
                  {formatDate(card.closedDueDate)}
                </span>
              )}
            </span>
            <span className="font-semibold text-expense tabular-nums">
              {formatCurrency(closed)}
            </span>
          </div>
        )}
        {card && account.creditLimit ? (
          <div className="space-y-1.5">
            <Progress
              value={Math.min(
                100,
                (card.committed / account.creditLimit) * 100,
              )}
              indicatorStyle={{ backgroundColor: color }}
            />
            <p className="text-xs text-muted-foreground">
              Limite livre: {formatCurrency(card.availableLimit ?? 0)} de{' '}
              {formatCurrency(account.creditLimit)}, já contando as parcelas
              futuras
            </p>
          </div>
        ) : null}
        {isCard && (
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={onInvoices}
          >
            <ReceiptText /> Faturas e parcelas
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function dayOrUndefined(value: FormDataEntryValue | null) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined
}

function AccountFormDialog({
  open,
  account,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  account?: Account
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [type, setType] = useState<AccountType>('CHECKING')
  const [color, setColor] = useState(colorPalette[1])
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setType(account?.type ?? 'CHECKING')
    setColor(account?.color ?? colorPalette[1])
    setError(null)
    setFieldErrors({})
  }, [open, account])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const initial = parseAmount(form.get('initialBalance'))
    const limit = parseAmount(form.get('creditLimit'))
    const body: AccountRequest = {
      name: String(form.get('name')).trim(),
      type,
      institution: String(form.get('institution')).trim() || undefined,
      initialBalance: Number.isNaN(initial) ? 0 : initial,
      creditLimit:
        type === 'CREDIT_CARD' && !Number.isNaN(limit) ? limit : undefined,
      color,
      archived: account?.archived ?? false,
      closingDay:
        type === 'CREDIT_CARD'
          ? dayOrUndefined(form.get('closingDay'))
          : undefined,
      dueDay:
        type === 'CREDIT_CARD' ? dayOrUndefined(form.get('dueDay')) : undefined,
      person: personFrom(form),
    }
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      if (account) await accountApi.update(account.id, body)
      else await accountApi.create(body)
      onOpenChange(false)
      onSaved()
    } catch (err) {
      // Limite do plano Grátis: a oferta do Premium abre no lugar do formulário.
      if (isPlanLimitError(err)) return onOpenChange(false)
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {account ? 'Editar conta' : 'Nova conta ou cartão'}
          </DialogTitle>
          <DialogDescription>
            O saldo atual é calculado a partir do saldo inicial e das
            movimentações.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Field label="Tipo" htmlFor="type" error={fieldErrors.type}>
            <NativeSelect
              id="type"
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
            >
              {Object.entries(accountTypes).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" htmlFor="name" error={fieldErrors.name}>
              <Input
                id="name"
                name="name"
                required
                maxLength={60}
                defaultValue={account?.name}
                placeholder="Ex.: Conta salário"
              />
            </Field>
            <Field
              label="Instituição (opcional)"
              htmlFor="institution"
              error={fieldErrors.institution}
            >
              <Input
                id="institution"
                name="institution"
                maxLength={60}
                defaultValue={account?.institution}
                placeholder="Ex.: Banco X"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Saldo inicial (R$)"
              htmlFor="initialBalance"
              error={fieldErrors.initialBalance}
              hint={
                type === 'CREDIT_CARD'
                  ? 'Use valor negativo para fatura já em aberto'
                  : undefined
              }
            >
              <Input
                id="initialBalance"
                name="initialBalance"
                inputMode="decimal"
                defaultValue={amountToInput(account?.initialBalance)}
                placeholder="0,00"
              />
            </Field>
            {type === 'CREDIT_CARD' && (
              <Field
                label="Limite (R$)"
                htmlFor="creditLimit"
                error={fieldErrors.creditLimit}
              >
                <Input
                  id="creditLimit"
                  name="creditLimit"
                  inputMode="decimal"
                  defaultValue={amountToInput(account?.creditLimit)}
                  placeholder="0,00"
                />
              </Field>
            )}
          </div>
          {type === 'CREDIT_CARD' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Dia do fechamento"
                htmlFor="closingDay"
                error={fieldErrors.closingDay}
              >
                <Input
                  id="closingDay"
                  name="closingDay"
                  type="number"
                  min={1}
                  max={31}
                  defaultValue={account?.closingDay}
                  placeholder="Ex.: 3"
                />
              </Field>
              <Field
                label="Dia do vencimento"
                htmlFor="dueDay"
                error={fieldErrors.dueDay}
              >
                <Input
                  id="dueDay"
                  name="dueDay"
                  type="number"
                  min={1}
                  max={31}
                  defaultValue={account?.dueDay}
                  placeholder="Ex.: 10"
                />
              </Field>
            </div>
          )}
          <PersonField id="account-person" item={account} />
          <div className="grid gap-2">
            <Label>Cor</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface AccountDialogState {
  open: boolean
  account?: Account
}

/** Onde está o dinheiro e o que vai vencer, na mesma tela. */
function AccountsPage() {
  const { aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [showArchived, setShowArchived] = useState(false)
  const [dialog, setDialog] = useState<AccountDialogState>({ open: false })
  const [month, setMonth] = useState(() => toYearMonth(new Date()))
  const [billDialog, setBillDialog] = useState<BillDialogState>({ open: false })

  return (
    <>
      <PageHeader
        title="Financeiro"
        description={
          aba
            ? 'O que vai vencer: boletos, mensalidades e valores a receber.'
            : 'Onde está o seu dinheiro: bancos, carteiras e cartões de crédito.'
        }
        actions={
          aba ? (
            <>
              <MonthPicker value={month} onChange={setMonth} allowFuture />
              <Button onClick={() => setBillDialog({ open: true })}>
                <Plus /> Novo vencimento
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-sm">
                <Switch
                  id="archived"
                  checked={showArchived}
                  onCheckedChange={setShowArchived}
                />
                <Label htmlFor="archived" className="font-normal">
                  Mostrar arquivadas
                </Label>
              </div>
              <Button onClick={() => setDialog({ open: true })}>
                <Plus /> Nova conta ou cartão
              </Button>
            </>
          )
        }
      />
      <Tabs
        value={aba ?? 'contas'}
        onValueChange={(v) =>
          void navigate({
            search: v === 'a-pagar' ? { aba: v } : {},
            replace: true,
          })
        }
      >
        <TabsList aria-label="Partes do Financeiro">
          <TabsTrigger value="contas">
            <Wallet className="size-4 max-sm:hidden" /> Contas e cartões
          </TabsTrigger>
          <TabsTrigger value="a-pagar">
            <CalendarClock className="size-4 max-sm:hidden" /> Contas a pagar
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {aba ? (
        <BillsTab
          month={month}
          editing={billDialog}
          setEditing={setBillDialog}
        />
      ) : (
        <AccountsTab
          showArchived={showArchived}
          dialog={dialog}
          setDialog={setDialog}
        />
      )}
    </>
  )
}

function AccountsTab({
  showArchived,
  dialog,
  setDialog,
}: {
  showArchived: boolean
  dialog: AccountDialogState
  setDialog: Dispatch<SetStateAction<AccountDialogState>>
}) {
  const [message, setMessage] = useState<string | null>(null)
  const [invoiceFor, setInvoiceFor] = useState<Account | null>(null)
  const { people, person } = usePersonFilter()
  const { data, error, isLoading, reload } = useAsync(
    () => accountApi.list(showArchived, person),
    [showArchived, person],
    `contas|${showArchived}|${person ?? ''}`,
  )
  // O extrato automático cai em qualquer conta da casa, não só nas da pessoa filtrada.
  const everyone = useAsync(
    () => (person ? accountApi.list() : Promise.resolve(data ?? [])),
    [person, data],
  )
  // O que vence no mês aparece junto do saldo; se falhar, a tela segue sem ele.
  const thisMonth = toYearMonth(new Date())
  const bills = useAsync(
    () => billApi.list(thisMonth, person),
    [thisMonth, person],
    billsKey(thisMonth, person),
  )
  const due = bills.data?.summary

  const active = (data ?? []).filter((a) => !a.archived)
  const total = active
    .filter((a) => a.type !== 'CREDIT_CARD' && a.type !== 'INVESTMENT')
    .reduce((s, a) => s + a.currentBalance, 0)
  const hasBroker = active.some((a) => a.type === 'INVESTMENT')
  const invoices = active
    .map(cardOf)
    .reduce((s, c) => s + (c ? c.openInvoice + c.closedInvoice : 0), 0)

  const groups = [
    {
      title: 'Contas',
      accounts: (data ?? []).filter((a) => a.type !== 'CREDIT_CARD'),
    },
    {
      title: 'Cartões de crédito',
      accounts: (data ?? []).filter((a) => a.type === 'CREDIT_CARD'),
    },
  ].filter((group) => group.accounts.length > 0)

  async function toggleArchive(account: Account) {
    setMessage(null)
    try {
      await accountApi.update(
        account.id,
        toRequest(account, { archived: !account.archived }),
      )
      void reload()
    } catch (err) {
      setMessage(apiErrorMessage(err))
    }
  }

  async function remove(account: Account) {
    if (!window.confirm(`Excluir a conta "${account.name}"?`)) return
    setMessage(null)
    try {
      await accountApi.remove(account.id)
      void reload()
    } catch (err) {
      if (apiErrorStatus(err) === 409) {
        if (
          window.confirm(
            `${apiErrorMessage(err)}\n\nDeseja arquivar a conta "${account.name}"?`,
          )
        ) {
          await toggleArchive({ ...account, archived: false })
        }
      } else {
        setMessage(apiErrorMessage(err))
      }
    }
  }

  return (
    <>
      <PersonFilter />
      {message && <FormError message={message} />}
      <BankFeedsCard
        accounts={everyone.data ?? []}
        onChanged={() => void reload()}
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : isLoading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : data?.length === 0 ? (
        <EmptyState
          title={
            person ? 'Nenhuma conta neste filtro' : 'Nenhuma conta cadastrada'
          }
          description={
            person
              ? 'Para mudar de quem é uma conta ou cartão, veja em “Todos” e escolha “Editar”.'
              : 'Cadastre uma conta para começar a registrar movimentações.'
          }
          action={
            <Button onClick={() => setDialog({ open: true })}>
              Cadastrar conta
            </Button>
          }
        />
      ) : (
        <>
          <StatPanel
            stats={[
              {
                label: 'Saldo em contas',
                value: formatCurrency(total),
                hint: hasBroker ? 'Sem contas de investimento' : undefined,
              },
              {
                label: 'Faturas em aberto',
                value: formatCurrency(invoices),
                className: 'text-expense',
              },
              ...(bills.error && !due
                ? []
                : [
                    {
                      label: 'Contas a pagar',
                      value: due && formatCurrency(due.toPay),
                      hint:
                        due &&
                        (due.overdueCount === 0
                          ? 'Pendentes neste mês'
                          : `${due.overdueCount} em atraso`),
                      className: 'text-expense',
                    },
                  ]),
            ]}
          />
          {/* Separados: o cartão tem mais informação e esticaria as contas ao lado. */}
          {groups.map(({ title, accounts }) => (
            <section key={title} className="space-y-3">
              <h2 className="font-semibold">{title}</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {accounts.map((account) => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    owner={personLabel(people, account.personId)}
                    onEdit={() => setDialog({ open: true, account })}
                    onArchive={() => void toggleArchive(account)}
                    onRemove={() => void remove(account)}
                    onInvoices={() => setInvoiceFor(account)}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
      <AccountFormDialog
        open={dialog.open}
        account={dialog.account}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        onSaved={reload}
      />
      {invoiceFor && (
        <InvoiceDialog
          account={invoiceFor}
          open
          onOpenChange={(open) => !open && setInvoiceFor(null)}
        />
      )}
    </>
  )
}
