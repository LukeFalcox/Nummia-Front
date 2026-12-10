import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, Rocket, X } from 'lucide-react'
import { accountApi, budgetApi, goalApi, transactionApi } from '#/api/api'
import { TransactionFormDialog } from '#/components/transactions/transaction-form-dialog'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Progress } from '#/components/ui/progress'
import { useAsync } from '#/hooks/use-async'
import { cn, toYearMonth } from '#/lib/utils'

/** Guarda por usuário que o checklist foi concluído ou dispensado, para não consultar a API à toa. */
const storageKey = (userId: string) => `nummia.onboarding.${userId}`

function readState(userId: string) {
  try {
    return localStorage.getItem(storageKey(userId))
  } catch {
    return null
  }
}

function saveState(userId: string, value: 'done' | 'dismissed') {
  try {
    localStorage.setItem(storageKey(userId), value)
  } catch {
    // armazenamento indisponível: o card volta na próxima visita
  }
}

interface Steps {
  account: boolean
  transaction: boolean
  budget: boolean
  goal: boolean
}

async function loadSteps(): Promise<Steps> {
  const [accounts, transactions, budgets, goals] = await Promise.all([
    accountApi.list(true),
    transactionApi.list({ size: 1 }),
    budgetApi.list(toYearMonth(new Date())),
    goalApi.list(),
  ])
  return {
    account: accounts.length > 0,
    transaction: transactions.totalElements > 0,
    budget: budgets.length > 0,
    goal: goals.length > 0,
  }
}

/**
 * Checklist de primeiro acesso no dashboard: criar uma conta, lançar a primeira
 * movimentação, definir um limite e criar uma meta. Some quando tudo estiver feito
 * ou quando o usuário dispensar.
 */
export function GettingStarted({
  userId,
  refreshKey,
  onChanged,
}: {
  userId: string
  /** Muda quando o dashboard recarrega, para reler o progresso. */
  refreshKey?: unknown
  /** Chamado depois de lançar uma movimentação pelo checklist. */
  onChanged?: () => void
}) {
  const [hidden, setHidden] = useState(() => readState(userId) !== null)
  const { data } = useAsync(
    () => (hidden ? Promise.resolve(undefined) : loadSteps()),
    [hidden, refreshKey],
  )

  const done = data ? Object.values(data).filter(Boolean).length : 0

  useEffect(() => {
    if (done === 4) saveState(userId, 'done')
  }, [done, userId])

  if (hidden || !data || done === 4) return null

  function dismiss() {
    saveState(userId, 'dismissed')
    setHidden(true)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Rocket className="size-4.5 text-primary" /> Primeiros passos
        </CardTitle>
        <CardDescription>
          {done} de 4 concluídos. Leva poucos minutos e deixa o seu painel
          completo.
        </CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Dispensar primeiros passos"
            onClick={dismiss}
          >
            <X />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={(done / 4) * 100} />
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Step
            n={1}
            done={data.account}
            title="Cadastre uma conta"
            hint="Banco, carteira ou cartão"
            to="/contas"
          />
          <Step
            n={2}
            done={data.transaction}
            title="Lance a primeira movimentação"
            hint="Uma receita ou despesa"
            dialog={!data.transaction && data.account}
            onChanged={onChanged}
            to="/movimentacoes"
          />
          <Step
            n={3}
            done={data.budget}
            title="Defina um limite de gastos"
            hint="Por categoria, para o mês"
            to="/categorias"
          />
          <Step
            n={4}
            done={data.goal}
            title="Crie uma meta"
            hint="Reserva, viagem, compra..."
            to="/metas"
          />
        </ol>
      </CardContent>
    </Card>
  )
}

function Step({
  n,
  done,
  title,
  hint,
  to,
  dialog,
  onChanged,
}: {
  n: number
  done: boolean
  title: string
  hint: string
  to: '/contas' | '/movimentacoes' | '/categorias' | '/metas'
  /** Abre o formulário de movimentação em vez de mudar de página. */
  dialog?: boolean
  onChanged?: () => void
}) {
  const body = (
    <>
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
          done
            ? 'border-primary bg-primary text-primary-foreground'
            : 'text-muted-foreground',
        )}
      >
        {done ? <Check className="size-4" /> : n}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm font-medium',
            done && 'text-muted-foreground line-through',
          )}
        >
          {title}
        </span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      {!done && <ChevronRight className="size-4 text-muted-foreground" />}
    </>
  )
  const className =
    'flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/60'

  if (done) {
    return (
      <li>
        <div className={cn(className, 'hover:bg-transparent')}>{body}</div>
      </li>
    )
  }
  if (dialog) {
    return (
      <li>
        <TransactionFormDialog
          onSaved={onChanged}
          trigger={
            <button type="button" className={className}>
              {body}
            </button>
          }
        />
      </li>
    )
  }
  return (
    <li>
      <Link to={to} className={className}>
        {body}
      </Link>
    </li>
  )
}
