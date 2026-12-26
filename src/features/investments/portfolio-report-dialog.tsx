import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { FileDown } from 'lucide-react'
import { goalApi } from '#/api/api'
import type { Goal } from '#/api/types'
import { Field, FormError } from '#/components/form'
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
import { useAuth } from '#/features/auth/auth-store'
import { loadPlan, savePlan } from '#/features/goals/simulate'
import { buildPortfolioReport } from '#/features/investments/portfolio-report'
import type { PortfolioData } from '#/features/investments/portfolio-report'
import {
  loadPdf,
  reloadApp,
  savePendingPdf,
} from '#/features/reports/load-report-pdf'
import { downloadFile } from '#/lib/download'
import { reportError } from '#/lib/monitoring'
import { formatCurrency, parseAmount, todayISO } from '#/lib/utils'

/** Identifica este PDF quando o download é retomado depois de recarregar a página. */
export const PORTFOLIO_PDF = 'carteira'

const MAX_MONTHLY = 1_000_000_000

/** Gera o relatório da carteira. `resume` continua um download que a versão nova interrompeu. */
export function PortfolioReportDialog({
  open,
  onOpenChange,
  data,
  resume = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: PortfolioData
  resume?: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Relatório da carteira</DialogTitle>
          <DialogDescription>
            Um PDF com gráficos da sua carteira, pronto para imprimir ou
            guardar.
          </DialogDescription>
        </DialogHeader>
        <ReportForm
          data={data}
          resume={resume}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function ReportForm({
  data,
  resume,
  onClose,
}: {
  data: PortfolioData
  resume: boolean
  onClose: () => void
}) {
  const { user } = useAuth()
  const [goals, setGoals] = useState<Array<Goal>>()
  const [monthly, setMonthly] = useState('')
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')

  // As metas ligadas à carteira entram no relatório, com o aporte já usado no simulador delas.
  useEffect(() => {
    let active = true
    goalApi
      .list()
      .then((all) => {
        if (!active) return
        const linked = all.filter(
          (g) => g.linkedToInvestments && g.status !== 'CANCELLED',
        )
        const saved = loadPlan(linked.at(0)?.id ?? PORTFOLIO_PDF).monthly ?? ''
        setGoals(linked)
        setMonthly((typed) => typed || saved)
        if (resume) void download(linked, saved, true)
      })
      .catch((error: unknown) => {
        reportError(error)
        if (active) setState('failed')
      })
    return () => {
      active = false
    }
  }, [])

  const amount = monthly.trim() ? parseAmount(monthly) : 0
  const valid = amount >= 0 && amount <= MAX_MONTHLY

  async function download(linked: Array<Goal>, typed: string, isRetry = false) {
    setState('working')
    const planId = linked.at(0)?.id ?? PORTFOLIO_PDF
    const plan = { ...loadPlan(planId), monthly: typed }
    savePlan(planId, plan)
    try {
      const module = await loadPdf(
        () => import('#/features/investments/portfolio-pdf'),
      )
      if (!module) {
        if (!isRetry && savePendingPdf(PORTFOLIO_PDF)) return reloadApp()
        setState('failed')
        return
      }
      const value = parseAmount(typed)
      const report = buildPortfolioReport(data, linked, {
        monthly: value > 0 ? value : undefined,
        birth:
          plan.birth && plan.birth > '1900' && plan.birth < todayISO()
            ? plan.birth
            : undefined,
      })
      downloadFile(
        module.portfolioPdf(report, user?.name),
        `nummia-carteira-${report.today}.pdf`,
      )
      onClose()
    } catch (error) {
      reportError(error)
      setState('failed')
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (goals && valid) void download(goals, monthly)
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
      <Field
        label="Quanto você investe por mês? (R$, opcional)"
        htmlFor="report-monthly"
        hint="Para calcular os juros compostos e quando você chega à meta. Fica só neste aparelho."
        error={
          valid
            ? undefined
            : `Informe um valor até ${formatCurrency(MAX_MONTHLY)}.`
        }
      >
        <Input
          id="report-monthly"
          inputMode="decimal"
          value={monthly}
          aria-invalid={!valid}
          onChange={(e) => setMonthly(e.target.value)}
          placeholder="Ex.: 500,00"
        />
      </Field>
      {goals && (
        <p className="rounded-lg bg-muted p-3 text-sm break-words text-muted-foreground">
          {goals.length > 0
            ? `O relatório também mostra a sua meta: ${goals.map((g) => g.name).join(', ')}.`
            : 'Para ver a sua meta no relatório, crie uma em Metas e ligue aos investimentos.'}
        </p>
      )}
      <FormError
        message={
          state === 'failed'
            ? 'Não foi possível gerar o PDF. Verifique sua internet, recarregue a página e tente de novo.'
            : null
        }
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!goals || !valid || state === 'working'}
        >
          <FileDown /> {state === 'working' ? 'Gerando…' : 'Baixar PDF'}
        </Button>
      </DialogFooter>
    </form>
  )
}
