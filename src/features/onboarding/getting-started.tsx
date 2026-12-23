import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, Rocket, X } from 'lucide-react'
import { accountApi, budgetApi, goalApi, transactionApi } from '#/api/api'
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
import { FirstExpenseForm } from '#/features/onboarding/first-expense-form'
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
 * Primeiro acesso no dashboard. Enquanto não há nenhuma movimentação, faz uma pergunta só
 * ("Qual foi seu último gasto?"); depois vira o checklist: conta, movimentação, limite e
 * meta. Some quando tudo estiver feito ou quando o usuário dispensar.
 */
export function GettingStarted({
  userId,
  refreshKey,
  onChanged,
}: {
  userId: string
  /** Muda quando o dashboard recarrega, para reler o progresso. */
  refreshKey?: unknown
  /** Chamado depois do primeiro lançamento, para o dashboard recarregar. */
  onChanged?: () => void
}) {
  const [hidden, setHidden] = useState(() => readState(userId) !== null)
  const [confirmation, setConfirmation] = useState<string | null>(null)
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

  const dismissButton = (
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
  )

  if (!data.transaction) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="size-4.5 text-primary" /> Qual foi seu último
            gasto?
          </CardTitle>
          <CardDescription>
            Comece por ele. O painel já se atualiza com o primeiro lançamento.
          </CardDescription>
          {dismissButton}
        </CardHeader>
        <CardContent>
          <FirstExpenseForm
            onSaved={(message) => {
              setConfirmation(message)
              onChanged?.()
            }}
          />
        </CardContent>
      </Card>
    )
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
        {dismissButton}
      </CardHeader>
      <CardContent className="space-y-4">
        {confirmation && (
          <p
            role="status"
            className="rounded-md bg-primary/10 px-3 py-2 text-sm"
          >
            {confirmation}
          </p>
        )}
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
}: {
  n: number
  done: boolean
  title: string
  hint: string
  to: '/contas' | '/movimentacoes' | '/categorias' | '/metas'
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
  return (
    <li>
      <Link to={to} className={className}>
        {body}
      </Link>
    </li>
  )
}
