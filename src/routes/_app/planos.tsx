import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  Check,
  Clock,
  Crown,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import { apiErrorMessage, billingApi } from '#/api/api'
import { PREMIUM_FEATURES } from '#/features/billing/pricing'
import { trialCountdown, trialDaysLeft } from '#/features/billing/trial'
import type { BillingCycle, LimitUsage, PlanOverview } from '#/api/types'
import { Field, FormError } from '#/components/form'
import { PageHeader } from '#/components/layout/page-header'
import { ErrorState } from '#/components/layout/states'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Input } from '#/components/ui/input'
import { Progress } from '#/components/ui/progress'
import { Skeleton } from '#/components/ui/skeleton'
import { useAsync } from '#/hooks/use-async'
import { cn, formatCurrency, formatDate, todayISO } from '#/lib/utils'

export const Route = createFileRoute('/_app/planos')({
  component: PlansPage,
})

function freeFeatures(limits: PlanOverview['freeLimits']) {
  return [
    'Movimentações, categorias e orçamentos ilimitados',
    'Dashboard e relatórios do mês',
    `Até ${limits.accounts} contas e ${limits.goals} metas ativas`,
    `${limits.assistantQuestions} perguntas por mês ao assistente`,
    ...(limits.imports != null
      ? [
          `${limits.imports} ${limits.imports === 1 ? 'importação' : 'importações'} de extrato por mês`,
        ]
      : []),
  ]
}

function longDate(value: string) {
  return formatDate(value, { day: '2-digit', month: 'long', year: 'numeric' })
}

function PlansPage() {
  const overview = useAsync(() => billingApi.plan())
  const [cycle, setCycle] = useState<BillingCycle>('YEARLY')
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const data = overview.data
  const pending = data?.subscription?.status === 'PENDING'
  const inTrial = data?.premiumSource === 'TRIAL'

  // Enquanto o pagamento está pendente, confere de tempos em tempos se já caiu.
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => void overview.reload(), 10_000)
    return () => window.clearInterval(timer)
  }, [pending, overview.reload])

  return (
    <>
      <PageHeader
        title="Planos"
        description="Comece grátis e assine o Premium quando quiser mais."
      />
      {overview.error && !data ? (
        <ErrorState error={overview.error} onRetry={overview.reload} />
      ) : !data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <>
          <CurrentPlanCard
            data={data}
            refreshing={overview.isLoading}
            onRefresh={() => void overview.reload()}
            onCancel={() => setCancelOpen(true)}
          />

          {data.plan === 'FREE' && <UsageCard data={data} />}

          {!data.billingEnabled && (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              As assinaturas ainda não estão disponíveis. Em breve você poderá
              assinar o Premium por aqui.
            </p>
          )}

          <div className="flex justify-center">
            <div
              className="inline-flex rounded-lg bg-muted p-1"
              role="radiogroup"
              aria-label="Periodicidade"
            >
              {(['MONTHLY', 'YEARLY'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={cycle === value}
                  onClick={() => setCycle(value)}
                  className={cn(
                    'rounded-md px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors',
                    cycle === value &&
                      'bg-background text-foreground shadow-sm',
                  )}
                >
                  {value === 'MONTHLY' ? 'Mensal' : 'Anual'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <PlanCard
              title="Grátis"
              price="R$ 0"
              period="para sempre"
              features={freeFeatures(data.freeLimits)}
              current={data.plan === 'FREE'}
            />
            <PlanCard
              title="Premium"
              highlight
              price={formatCurrency(
                cycle === 'MONTHLY' ? data.prices.monthly : data.prices.yearly,
              )}
              period={cycle === 'MONTHLY' ? 'por mês' : 'por ano'}
              note={
                cycle === 'YEARLY'
                  ? `Equivale a ${formatCurrency(data.prices.yearly / 12)}/mês — economia de ${formatCurrency(data.prices.monthly * 12 - data.prices.yearly)} no ano`
                  : 'Cancele quando quiser'
              }
              features={PREMIUM_FEATURES}
              current={data.plan === 'PREMIUM'}
              action={
                data.plan === 'PREMIUM' &&
                !inTrial &&
                data.subscription?.status !== 'CANCELED' ? null : (
                  <Button
                    className="w-full"
                    size="lg"
                    disabled={!data.billingEnabled}
                    onClick={() => setCheckoutOpen(true)}
                  >
                    <Crown />
                    {data.plan === 'PREMIUM' && !inTrial
                      ? 'Reativar a assinatura'
                      : pending
                        ? 'Gerar nova fatura'
                        : 'Assinar o Premium'}
                  </Button>
                )
              }
            />
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Pagamento por Pix, boleto ou cartão de crédito, processado pelo
            Asaas. A Nummia não recebe nem guarda os dados do seu cartão.
          </p>
        </>
      )}

      {checkoutOpen && data && (
        <CheckoutDialog
          cycle={cycle}
          price={cycle === 'MONTHLY' ? data.prices.monthly : data.prices.yearly}
          trialEndsOn={inTrial ? data.trialEndsOn : undefined}
          onClose={() => setCheckoutOpen(false)}
          onCreated={() => void overview.reload()}
        />
      )}
      {cancelOpen && data?.subscription && (
        <CancelDialog
          until={data.subscription.currentPeriodEnd}
          onClose={() => setCancelOpen(false)}
          onCanceled={() => void overview.reload()}
        />
      )}
    </>
  )
}

/** Frase que explica de onde vem o plano atual. */
function planDescription(data: PlanOverview) {
  const sub = data.subscription
  const daysLeft = trialDaysLeft(data)
  if (daysLeft !== null && data.trialEndsOn)
    return `Teste grátis do Premium até ${longDate(data.trialEndsOn)} (${trialCountdown(daysLeft)}). Depois você volta para o Grátis, sem cobrança e sem perder nada do que lançou.`
  if (data.premiumSource === 'LIFETIME')
    return 'Seu Premium é vitalício: não vence e não tem cobrança.'
  if (data.premiumSource === 'FAMILY')
    return 'Você usa o Premium da conta família de que participa. Não há nada para pagar.'
  if (data.plan === 'PREMIUM' && sub?.currentPeriodEnd)
    return sub.status === 'CANCELED'
      ? `Assinatura cancelada. O Premium continua até ${longDate(sub.currentPeriodEnd)}.`
      : `Premium ${sub.cycle === 'YEARLY' ? 'anual' : 'mensal'} pago até ${longDate(sub.currentPeriodEnd)}. A renovação é automática.`
  if (data.trialEndsOn && data.trialEndsOn < todayISO() && !sub)
    return `Seu teste grátis terminou em ${longDate(data.trialEndsOn)}. Você está no plano Grátis e tudo o que lançou continua aqui.`
  return 'Você está no plano Grátis.'
}

function CurrentPlanCard({
  data,
  refreshing,
  onRefresh,
  onCancel,
}: {
  data: PlanOverview
  refreshing: boolean
  onRefresh: () => void
  onCancel: () => void
}) {
  const sub = data.subscription
  const premium = data.plan === 'PREMIUM'

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Seu plano:
          {premium ? (
            <Badge variant="income">
              <Crown /> Premium
            </Badge>
          ) : (
            <Badge variant="outline">Grátis</Badge>
          )}
        </CardTitle>
        <CardDescription>{planDescription(data)}</CardDescription>
      </CardHeader>
      {(sub?.status === 'PENDING' ||
        sub?.status === 'OVERDUE' ||
        (premium && sub?.status === 'ACTIVE')) && (
        <CardContent className="grid gap-3">
          {sub.status === 'PENDING' && (
            <div className="flex flex-wrap items-start gap-3 rounded-lg bg-muted p-4 text-sm">
              <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="grid flex-1 gap-1">
                <p className="font-medium">Aguardando o pagamento</p>
                <p className="text-muted-foreground">
                  Pague a fatura com Pix, boleto ou cartão. Pix e cartão liberam
                  o Premium em instantes; boleto, em até 3 dias úteis.
                </p>
              </div>
            </div>
          )}
          {sub.status === 'OVERDUE' && (
            <div className="flex flex-wrap items-start gap-3 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p className="flex-1">
                Há uma fatura vencida.{' '}
                {premium
                  ? 'Pague para não perder o Premium quando o período atual acabar.'
                  : 'Pague para voltar ao Premium.'}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {sub.pendingInvoiceUrl && (
              <Button asChild>
                <a
                  href={sub.pendingInvoiceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink /> Abrir fatura
                </a>
              </Button>
            )}
            {(sub.status === 'PENDING' || sub.status === 'OVERDUE') && (
              <Button
                variant="outline"
                onClick={onRefresh}
                disabled={refreshing}
              >
                <RefreshCw className={cn(refreshing && 'animate-spin')} /> Já
                paguei, atualizar
              </Button>
            )}
            {premium && sub.status !== 'PENDING' && (
              <Button variant="ghost" onClick={onCancel}>
                Cancelar assinatura
              </Button>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

function UsageRow({ label, usage }: { label: string; usage: LimitUsage }) {
  const max = usage.max ?? 0
  const full = usage.max != null && usage.used >= max
  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span
          className={cn('tabular-nums', full && 'font-medium text-expense')}
        >
          {usage.used} de {max}
        </span>
      </div>
      <Progress
        value={max ? (usage.used / max) * 100 : 0}
        indicatorClassName={cn(full && 'bg-expense')}
      />
    </div>
  )
}

function UsageCard({ data }: { data: PlanOverview }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Uso do plano Grátis</CardTitle>
        <CardDescription>
          Ao chegar no limite, assine o Premium para continuar adicionando.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <UsageRow label="Contas ativas" usage={data.usage.accounts} />
        <UsageRow label="Metas ativas" usage={data.usage.goals} />
        <UsageRow
          label="Perguntas ao assistente (mês)"
          usage={data.usage.assistantQuestions}
        />
        {data.usage.imports && (
          <UsageRow
            label="Importações de extrato (mês)"
            usage={data.usage.imports}
          />
        )}
      </CardContent>
    </Card>
  )
}

function PlanCard({
  title,
  price,
  period,
  note,
  features,
  current,
  highlight,
  action,
}: {
  title: string
  price: string
  period: string
  note?: string
  features: Array<string>
  current: boolean
  highlight?: boolean
  action?: ReactNode
}) {
  return (
    <Card className={cn(highlight && 'border-primary shadow-md')}>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            {highlight && <Crown className="size-5 text-primary" />}
            {title}
          </span>
          {current && <Badge variant="secondary">Plano atual</Badge>}
        </CardTitle>
        <div className="pt-2">
          <span className="text-3xl font-semibold tracking-tight">{price}</span>{' '}
          <span className="text-sm text-muted-foreground">{period}</span>
        </div>
        {note && <p className="text-xs text-income">{note}</p>}
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 text-sm">
          {features.map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              {feature}
            </li>
          ))}
        </ul>
      </CardContent>
      {action && <CardFooter className="mt-6">{action}</CardFooter>}
    </Card>
  )
}

/** Máscara simples de CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00). */
function maskCpfCnpj(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 14)
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

function CheckoutDialog({
  cycle,
  price,
  trialEndsOn,
  onClose,
  onCreated,
}: {
  cycle: BillingCycle
  price: number
  /** Durante o teste grátis: a primeira cobrança vence no último dia dele. */
  trialEndsOn?: string
  onClose: () => void
  onCreated: () => void
}) {
  const [cpf, setCpf] = useState('')
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (cpf.replace(/\D/g, '').length < 11) {
      setError('Informe um CPF ou CNPJ válido.')
      return
    }
    setSubmitting(true)
    setError(null)
    // A aba precisa ser aberta ainda no clique: depois do await, Safari e outros
    // navegadores bloqueiam o pop-up. Ela recebe o endereço da fatura quando chega.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    try {
      const result = await billingApi.checkout({ cycle, cpfCnpj: cpf })
      setInvoiceUrl(result.invoiceUrl)
      onCreated()
      if (tab) tab.location.href = result.invoiceUrl
    } catch (err) {
      tab?.close()
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {invoiceUrl ? (
          <>
            <DialogHeader>
              <DialogTitle>Fatura criada</DialogTitle>
              <DialogDescription>
                Abrimos a página de pagamento em uma nova aba. Pague com Pix,
                boleto ou cartão. Assim que o pagamento for confirmado, o
                Premium é liberado automaticamente.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
              <Button asChild>
                <a href={invoiceUrl} target="_blank" rel="noreferrer">
                  <ExternalLink /> Abrir página de pagamento
                </a>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                Assinar o Premium {cycle === 'MONTHLY' ? 'mensal' : 'anual'}
              </DialogTitle>
              <DialogDescription>
                {formatCurrency(price)}{' '}
                {cycle === 'MONTHLY' ? 'por mês' : 'por ano'}, com renovação
                automática. Cancele quando quiser.
                {trialEndsOn &&
                  ` A primeira cobrança vence em ${longDate(trialEndsOn)}, no fim do teste grátis: se pagar antes, você não perde os dias que faltam.`}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
              <Field
                label="CPF ou CNPJ"
                htmlFor="cpf"
                hint="Exigido para emitir a cobrança. É enviado só ao Asaas; a Nummia não guarda esse dado."
              >
                <Input
                  id="cpf"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(maskCpfCnpj(e.target.value))}
                />
              </Field>
              <FormError message={error} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Gerando fatura…'
                    : 'Continuar para o pagamento'}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({
  until,
  onClose,
  onCanceled,
}: {
  until?: string
  onClose: () => void
  onCanceled: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function confirm() {
    setSubmitting(true)
    setError(null)
    try {
      await billingApi.cancel()
      onCanceled()
      onClose()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar assinatura</DialogTitle>
          <DialogDescription>
            Não haverá novas cobranças.
            {until &&
              ` Você continua com o Premium até ${longDate(until)} e depois volta para o plano Grátis.`}{' '}
            Seus dados não são apagados.
          </DialogDescription>
        </DialogHeader>
        <FormError message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Manter o Premium
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={submitting}>
            {submitting ? 'Cancelando…' : 'Cancelar assinatura'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
