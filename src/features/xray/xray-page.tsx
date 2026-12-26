import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ImageDown, RefreshCw, Save } from 'lucide-react'
import { wakeServer } from '#/api/server-wakeup'
import { FormError } from '#/components/form'
import { FitValue } from '#/components/money'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { authStore } from '#/features/auth/auth-store'
import { keepXrayStatement } from '#/features/import/shared-statement'
import { Footer, Header } from '#/features/landing/landing-page'
import { MotionProvider } from '#/features/landing/motion'
import { usePageMeta } from '#/lib/seo'
import { markSignupFeature } from '#/lib/signup-source'
import { formatCurrency, formatDate, formatPercent } from '#/lib/utils'
import { analyze } from './analyze'
import type { XrayReport } from './analyze'
import { clearPendingFile, peekPendingFile } from './pending-file'
import { sampleStatement } from './sample'
import { shareXray } from './share-image'
import { StatementDrop } from './statement-drop'
import { StatementError, readStatementFile } from './statement-parser'

const money = (cents: number) => formatCurrency(cents / 100)

/** Projeções são estimativas: sem centavos. */
const estimate = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  })

const HOW_TO = '/blog/como-importar-extrato-do-banco-ofx-csv'

interface Result {
  report: XrayReport
  /** Nulo no exemplo. */
  file: File | null
}

export function XrayPage() {
  usePageMeta({
    title: 'Raio-X do extrato: veja para onde foi o seu dinheiro',
    description:
      'Solte o extrato do banco em OFX ou CSV e veja na hora os gastos por categoria, as assinaturas e os pequenos gastos somados. Grátis, sem cadastro e sem conectar o banco.',
    path: '/raio-x',
  })
  const { exemplo } = useSearch({ from: '/raio-x' })
  const navigate = useNavigate()
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const open = useCallback(async (file: File) => {
    setError(null)
    try {
      const report = analyze(await readStatementFile(file))
      if (report.expenseCount === 0 && report.cardPaymentCents === 0)
        throw new StatementError(
          'Este arquivo não tem nenhum gasto. Envie o extrato de um período com compras ou pagamentos.',
        )
      setResult({ report, file })
      window.scrollTo({ top: 0 })
    } catch (err) {
      setResult(null)
      setError(
        err instanceof StatementError
          ? err.message
          : 'Não conseguimos ler este arquivo. Exporte o extrato de novo em OFX ou CSV.',
      )
    }
  }, [])

  useEffect(() => {
    // Já acorda a API (Render Free) para quem decidir salvar em uma conta.
    void wakeServer()
    const file = peekPendingFile()
    if (file) void open(file).then(clearPendingFile)
  }, [open])

  useEffect(() => {
    if (exemplo) setResult({ report: analyze(sampleStatement()), file: null })
  }, [exemplo])

  // Leva o leitor de tela para o resultado.
  useEffect(() => {
    if (result) heading.current?.focus({ preventScroll: true })
  }, [result])

  function reset() {
    setResult(null)
    setError(null)
    if (exemplo) void navigate({ to: '/raio-x', search: {} })
    window.scrollTo({ top: 0 })
  }

  return (
    <MotionProvider>
      <div className="min-h-svh bg-background text-foreground">
        <Header />
        <main>
          <section className="bg-sidebar px-4 pt-28 pb-28 text-center md:pt-36">
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-4xl font-semibold tracking-tight text-white outline-none sm:text-5xl"
            >
              {result ? 'Seu Raio-X está pronto' : 'Raio-X do extrato'}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-sidebar-muted">
              {result
                ? result.file
                  ? period(result.report)
                  : 'Este é um exemplo, com lançamentos inventados.'
                : 'Solte o extrato do banco e veja na hora para onde foi o seu dinheiro. Sem cadastro e sem conectar o banco.'}
            </p>
          </section>

          <div className="mx-auto -mt-16 max-w-5xl px-4 pb-20 md:px-6">
            {result ? (
              <Report {...result} onReset={reset} />
            ) : (
              <div className="mx-auto max-w-2xl space-y-5">
                <StatementDrop
                  onFile={(file) => void open(file)}
                  className="shadow-lg"
                />
                <FormError message={error} />
                <p className="text-center text-sm text-muted-foreground">
                  <a
                    href={HOW_TO}
                    className="font-medium text-primary hover:underline"
                  >
                    Como baixar o extrato no seu banco
                  </a>
                  {' · '}
                  <Link
                    to="/raio-x"
                    search={{ exemplo: true }}
                    className="font-medium text-primary hover:underline"
                  >
                    Ver um exemplo
                  </Link>
                </p>
              </div>
            )}
          </div>
        </main>
        <Footer />
      </div>
    </MotionProvider>
  )
}

function period({ kind, from, to }: XrayReport): string {
  const options = { day: 'numeric', month: 'long', year: 'numeric' } as const
  return `${kind === 'card' ? 'Fatura' : 'Extrato'} de ${formatDate(from, options)} a ${formatDate(to, options)}`
}

function Report({ report, file, onReset }: Result & { onReset: () => void }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const recurringTotal = report.recurring.reduce((t, r) => t + r.cents, 0)
  const smallYearly = report.small.reduce((t, s) => t + s.yearlyCents, 0)

  async function save() {
    setError(null)
    if (file) {
      try {
        await keepXrayStatement(file)
        markSignupFeature('raio-x')
      } catch {
        setError(
          'O navegador não deixou guardar o arquivo, talvez pelo modo privado. Crie a conta e importe o extrato em Movimentações.',
        )
        return
      }
    }
    // Quem já tem sessão cai direto na revisão da importação.
    await navigate({
      to: authStore.isAuthenticated() ? '/movimentacoes' : '/cadastro',
    })
  }

  async function share() {
    setError(null)
    try {
      await shareXray(report)
    } catch {
      setError('Não conseguimos gerar a imagem neste navegador.')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="shadow-lg">
        <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 sm:flex-1">
            <p className="text-sm text-muted-foreground">Você gastou</p>
            <FitValue
              size={2.25}
              className="mt-1"
              textClassName="leading-tight tracking-tight"
            >
              {money(report.expenseCents)}
            </FitValue>
            <p className="mt-2 text-sm text-muted-foreground">
              em {report.expenseCount}{' '}
              {report.expenseCount === 1 ? 'lançamento' : 'lançamentos'}
              {report.incomeCents > 0 &&
                ` · entraram ${money(report.incomeCents)}`}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <Button size="lg" onClick={() => void save()}>
              <Save />
              {file ? 'Salvar em uma conta grátis' : 'Criar conta grátis'}
            </Button>
            <Button variant="outline" onClick={() => void share()}>
              <ImageDown /> Imagem para compartilhar
            </Button>
            <p className="text-xs text-muted-foreground">
              A imagem não mostra valores em reais.
            </p>
          </div>
        </CardContent>
      </Card>
      <FormError message={error} />

      {report.cardPaymentCents > 0 && (
        <p className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
          Há {money(report.cardPaymentCents)} em pagamento de fatura do cartão,
          fora da soma acima. Para ver o que tem dentro, faça o Raio-X da fatura
          também.
        </p>
      )}

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="space-y-4">
          {report.categories.length > 0 && (
            <Panel title="Para onde foi o dinheiro">
              <ul className="space-y-4">
                {report.categories.map((c) => (
                  <li key={c.name}>
                    <div className="flex flex-wrap justify-between gap-x-3 text-sm">
                      <span className="font-medium">{c.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {money(c.cents)} · {formatPercent(c.percentage)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${c.percentage}%`,
                          backgroundColor: c.color,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {report.small.length > 0 && (
            <Panel
              title="Pequenos gastos somados"
              summary={
                <>
                  Nesse ritmo, <strong>{estimate(smallYearly)}</strong> em um
                  ano
                </>
              }
            >
              <Rows
                items={report.small.map((s) => ({
                  label: s.label,
                  hint: `${s.count} vezes · ${estimate(s.yearlyCents)} em um ano`,
                  value: money(s.cents),
                }))}
              />
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel
            title="Assinaturas e cobranças que se repetem"
            summary={
              recurringTotal > 0 && (
                <>
                  <strong>{money(recurringTotal)}</strong> por mês, ou{' '}
                  <strong>{estimate(recurringTotal * 12)}</strong> em um ano
                </>
              )
            }
          >
            {report.recurring.length > 0 ? (
              <Rows
                items={report.recurring.map((r) => ({
                  label: r.name,
                  value: money(r.cents),
                }))}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Não encontramos nenhuma. Um extrato com dois meses ou mais
                mostra melhor o que se repete.
              </p>
            )}
          </Panel>

          {report.largest.length > 0 && (
            <Panel title="Maiores gastos">
              <Rows
                items={report.largest.map((e) => ({
                  label: e.description,
                  hint: `${formatDate(e.date)} · ${e.category}`,
                  value: money(e.cents),
                }))}
              />
            </Panel>
          )}

          {report.outliers.length > 0 && (
            <Panel title="Fora do padrão">
              <Rows
                items={report.outliers.map((e) => ({
                  label: e.description,
                  hint: `${e.times.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes o seu gasto típico em ${e.category}`,
                  value: money(e.cents),
                }))}
              />
            </Panel>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 pt-4 text-center">
        <p className="max-w-xl text-sm text-muted-foreground">
          As categorias são sugeridas pela descrição de cada lançamento e podem
          ter erros. Na sua conta, dá para corrigir.
        </p>
        <Button variant="ghost" onClick={onReset}>
          <RefreshCw /> Analisar outro extrato
        </Button>
      </div>
    </div>
  )
}

function Panel({
  title,
  summary,
  children,
}: {
  title: string
  summary?: ReactNode
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {summary && <p className="text-sm">{summary}</p>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Rows({
  items,
}: {
  items: Array<{ label: string; hint?: string; value: string }>
}) {
  return (
    <ul className="divide-y">
      {items.map((item, i) => (
        <li
          key={i}
          className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{item.label}</p>
            {item.hint && (
              <p className="text-xs text-muted-foreground">{item.hint}</p>
            )}
          </div>
          <span className="shrink-0 text-sm font-medium tabular-nums">
            {item.value}
          </span>
        </li>
      ))}
    </ul>
  )
}
