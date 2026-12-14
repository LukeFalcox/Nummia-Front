import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  BellRing,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  CreditCard,
  Crown,
  FileUp,
  KeyRound,
  LineChart,
  Lock,
  PieChart,
  Repeat,
  ScanSearch,
  ShieldCheck,
  Target,
  Users,
  Wallet,
} from 'lucide-react'
import { wakeServer } from '#/api/server-wakeup'
import { Logo } from '#/components/brand/logo'
import { Button } from '#/components/ui/button'
import { PRICING } from '#/features/billing/pricing'
import { LEGAL } from '#/features/legal/legal-info'
import { usePageMeta } from '#/lib/seo'
import { cn } from '#/lib/utils'
import { ProductMockup } from './product-mockup'
import { Reveal } from './reveal'

/** Valores e limites dos planos — manter iguais a `nummia.billing` no application.yml do back-end. */
export { PRICING }

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const NAV = [
  { hash: 'recursos', label: 'Recursos' },
  { hash: 'assistente', label: 'Assistente' },
  { hash: 'precos', label: 'Preços' },
  { hash: 'duvidas', label: 'Dúvidas' },
]

export function LandingPage() {
  usePageMeta({ path: '/' })
  // Já acorda a API (Render Free) enquanto o visitante lê a página.
  useEffect(() => {
    void wakeServer()
  }, [])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <Header />
      <main>
        <Hero />
        <TrustStrip />
        <Features />
        <Assistant />
        <HowItWorks />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}

/* ------------------------------------------------------------------ */

export function Header() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-300',
        scrolled
          ? 'border-b border-white/10 bg-sidebar/85 shadow-lg shadow-black/10 backdrop-blur-xl'
          : 'bg-transparent',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
        <Link to="/" hash="topo" aria-label="Nummia — início">
          <Logo className="text-white" />
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.hash}
              to="/"
              hash={item.hash}
              className="rounded-md px-3 py-2 text-sm text-sidebar-muted transition-colors hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            to="/login"
            className="rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:text-white"
          >
            Entrar
          </Link>
          <Button
            asChild
            size="sm"
            className="bg-sidebar-primary text-sidebar hover:bg-sidebar-primary/90"
          >
            <Link to="/cadastro">Criar conta</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}

/* ------------------------------------------------------------------ */

function Hero() {
  return (
    <section
      id="topo"
      className="relative isolate overflow-hidden bg-sidebar pt-32 pb-24 text-sidebar-foreground md:pt-40 md:pb-32"
    >
      {/* fundo: grade + brilhos */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.15]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgb(255 255 255 / 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.14) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage:
            'radial-gradient(ellipse 70% 60% at 50% 30%, black 40%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -top-40 left-1/2 -z-10 size-[42rem] -translate-x-1/2 rounded-full bg-sidebar-primary/25 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-48 -left-32 -z-10 size-[30rem] rounded-full bg-chart-2/20 blur-[110px]"
      />

      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 md:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="mx-auto max-w-2xl text-center xl:mx-0 xl:text-left">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-sidebar-foreground backdrop-blur">
              <ShieldCheck className="size-3.5 text-sidebar-primary" />
              Sem conectar o banco e sem dar senha
            </span>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-6 text-4xl leading-[1.05] font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Seu dinheiro,{' '}
              <span className="bg-linear-to-r from-sidebar-primary via-[oklch(0.85_0.12_175)] to-chart-2 bg-clip-text text-transparent">
                finalmente
              </span>{' '}
              em ordem.
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-sidebar-muted xl:mx-0">
              Contas, cartões, gastos e metas num só lugar — com alertas antes
              de estourar o orçamento e um assistente que mostra na hora para
              onde o seu dinheiro está indo.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center xl:justify-start">
              <Button
                asChild
                size="lg"
                className="h-12 w-full bg-sidebar-primary px-7 text-base text-sidebar shadow-lg shadow-sidebar-primary/25 hover:bg-sidebar-primary/90 sm:w-auto"
              >
                <Link to="/cadastro">
                  Começar grátis
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-12 w-full px-6 text-base text-sidebar-foreground hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <a href="#recursos">Ver como funciona</a>
              </Button>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-sidebar-muted xl:justify-start">
              {[
                'Grátis para começar',
                'Sem cartão de crédito',
                'Cancele quando quiser',
              ].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="size-4 text-sidebar-primary" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal delay={200} className="xl:pl-4">
          <ProductMockup />
        </Reveal>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

function TrustStrip() {
  const items = [
    { icon: Lock, label: 'Conexão criptografada' },
    { icon: KeyRound, label: 'Verificação em duas etapas' },
    { icon: ShieldCheck, label: 'Em conformidade com a LGPD' },
    { icon: CreditCard, label: 'Pagamento seguro via Asaas' },
  ]
  return (
    <section className="border-b bg-card">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-5 px-4 py-8 md:grid-cols-4 md:px-6">
        {items.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex items-center justify-center gap-2.5 text-sm text-muted-foreground"
          >
            <Icon className="size-4.5 shrink-0 text-primary" />
            {label}
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

export function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string
  title: ReactNode
  text?: string
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold tracking-wide text-primary uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {text && (
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          {text}
        </p>
      )}
    </Reveal>
  )
}

function Features() {
  return (
    <section id="recursos" className="scroll-mt-16 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <SectionHeading
          eyebrow="Recursos"
          title="Tudo o que você precisa para cuidar do seu dinheiro"
          text="Sem planilhas, sem complicação. O Nummia organiza, calcula e avisa — você só toma as decisões."
        />

        <div className="mt-16 grid gap-4 md:grid-cols-3 md:grid-rows-[auto_auto]">
          {/* destaque grande */}
          <Reveal className="md:col-span-2 md:row-span-1">
            <FeatureCard
              icon={LineChart}
              title="Visão completa em um painel"
              text="Saldo de todas as contas, receitas, despesas, evolução mês a mês e para onde foi cada real — atualizado a cada lançamento."
              className="h-full"
            >
              <div className="mt-6 flex h-28 items-end gap-2">
                {[38, 52, 45, 64, 58, 72, 66, 80, 74, 88, 82, 95].map(
                  (height, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-t-md bg-linear-to-t from-primary/70 to-chart-2/70 transition-all duration-500 group-hover:from-primary group-hover:to-chart-2"
                      style={{ height: `${height}%` }}
                    />
                  ),
                )}
              </div>
            </FeatureCard>
          </Reveal>

          <Reveal delay={80}>
            <FeatureCard
              icon={PieChart}
              title="Limites por categoria"
              text="Defina quanto quer gastar com mercado, lazer ou delivery e acompanhe o quanto já usou."
              className="h-full"
            >
              <div className="mt-6 space-y-3">
                <BudgetBar label="Mercado" percent={82} tone="bg-chart-3" />
                <BudgetBar label="Lazer" percent={45} tone="bg-primary" />
                <BudgetBar label="Delivery" percent={104} tone="bg-expense" />
              </div>
            </FeatureCard>
          </Reveal>

          <Reveal delay={0}>
            <FeatureCard
              icon={Target}
              title="Metas com prazo"
              text="Viagem, reserva de emergência, carro novo: o Nummia calcula quanto guardar por mês e pode fazer o aporte sozinho, todo mês, no dia que você escolher."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={80}>
            <FeatureCard
              icon={BellRing}
              title="Alertas antes do aperto"
              text="Aviso quando um limite chega perto do fim, lembrete de contas a vencer e resumo do mês."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={160}>
            <FeatureCard
              icon={ScanSearch}
              title="Gastos fora do padrão"
              text="Detecta despesas muito acima da sua média e sugere limites com base no seu histórico real."
              className="h-full"
            />
          </Reveal>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Reveal>
            <FeatureCard
              icon={Wallet}
              title="Cartão com fatura e parcelas"
              text="Lance “10x de R$ 120” uma vez só: as parcelas caem nas faturas certas, com o fechamento e o vencimento do seu cartão."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={80}>
            <FeatureCard
              icon={CalendarClock}
              title="Contas a pagar e a receber"
              text="Aluguel, luz, boletos e o que vão te pagar, em lista ou calendário. Marcou como paga, o lançamento já entra no extrato."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={160}>
            <FeatureCard
              icon={Users}
              title="Conta família ou do casal"
              text="Até 4 pessoas no mesmo orçamento, cada uma com o próprio login, e você vê quem lançou cada gasto. No Premium."
              className="h-full"
            />
          </Reveal>
          <Reveal>
            <FeatureCard
              icon={Repeat}
              title="Recorrentes automáticas"
              text="Salário, assinaturas e aluguel entram sozinhos todo mês, sem precisar lançar de novo."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={80}>
            <FeatureCard
              icon={FileUp}
              title="Importe e exporte"
              text="Traga o extrato do banco em OFX ou CSV e leve todos os seus dados para uma planilha quando quiser."
              className="h-full"
            />
          </Reveal>
          <Reveal delay={160}>
            <FeatureCard
              icon={ShieldCheck}
              title="Privacidade de verdade"
              text="Você registra só o que quiser, sem conectar o banco. Seus dados não são vendidos e podem ser apagados quando você quiser."
              className="h-full"
            />
          </Reveal>
        </div>
      </div>
    </section>
  )
}

function FeatureCard({
  icon: Icon,
  title,
  text,
  className,
  children,
}: {
  icon: typeof Wallet
  title: string
  text: string
  className?: string
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border bg-card p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5',
        className,
      )}
    >
      <div className="absolute -top-16 -right-16 size-40 rounded-full bg-primary/5 blur-2xl transition-colors duration-300 group-hover:bg-primary/10" />
      <span className="relative flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground ring-1 ring-primary/10">
        <Icon className="size-5" />
      </span>
      <h3 className="relative mt-5 text-lg font-semibold">{title}</h3>
      <p className="relative mt-2 leading-relaxed text-muted-foreground">
        {text}
      </p>
      {children && <div className="relative">{children}</div>}
    </div>
  )
}

function BudgetBar({
  label,
  percent,
  tone,
}: {
  label: string
  percent: number
  tone: string
}) {
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span
          className={percent > 100 ? 'text-expense' : 'text-muted-foreground'}
        >
          {percent}%
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full', tone)}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Assistant() {
  return (
    <section
      id="assistente"
      className="relative scroll-mt-16 overflow-hidden border-y bg-muted/40 py-24 md:py-32"
    >
      <div
        aria-hidden="true"
        className="absolute top-1/2 -right-40 size-[32rem] -translate-y-1/2 rounded-full bg-primary/10 blur-[100px]"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 md:px-6 lg:grid-cols-2">
        <Reveal>
          <p className="text-sm font-semibold tracking-wide text-primary uppercase">
            Assistente financeiro
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Pergunte e veja os seus números na hora
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            “Qual é o meu saldo?”, “Onde gastei mais este mês?”, “Como estão
            minhas metas?”. O assistente responde com os dados das suas contas,
            sem você abrir nenhum relatório.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              'Respostas com os seus números, não com dicas genéricas',
              'Dicas de economia com base nos seus gastos do mês',
              'Histórico da conversa salvo para consultar depois',
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" />
                </span>
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120}>
          <div className="relative rounded-2xl border bg-card p-5 shadow-2xl shadow-primary/5">
            <div className="flex items-center gap-3 border-b pb-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-linear-to-br from-primary to-chart-2 text-primary-foreground">
                <Bot className="size-4.5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Assistente Nummia</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-income" />
                  consultando os seus dados
                </p>
              </div>
            </div>
            <div className="space-y-4 pt-5 text-sm">
              <ChatBubble from="user">Onde eu mais gastei este mês?</ChatBubble>
              <ChatBubble from="bot">
                Em novembro você gastou <strong>R$ 5.130</strong>. Principais
                categorias: <strong>Moradia (R$ 1.950)</strong>,{' '}
                <strong>Mercado (R$ 1.330)</strong> e{' '}
                <strong>Lazer (R$ 1.020)</strong>.
              </ChatBubble>
              <ChatBubble from="user">Como estão minhas metas?</ChatBubble>
              <ChatBubble from="bot">
                <strong>Viagem de férias</strong>: R$ 3.200 de R$ 4.800 (67%).
                Guarde <strong>R$ 400 por mês</strong> para cumprir o prazo.
              </ChatBubble>
            </div>
            <p className="mt-5 text-center text-[11px] text-muted-foreground">
              Exemplo ilustrativo de conversa
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function ChatBubble({
  from,
  children,
}: {
  from: 'user' | 'bot'
  children: ReactNode
}) {
  return (
    <div className={cn('flex', from === 'user' && 'justify-end')}>
      <p
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed',
          from === 'user'
            ? 'rounded-br-md bg-primary text-primary-foreground'
            : 'rounded-bl-md bg-muted [&_strong]:font-semibold [&_strong]:text-foreground',
        )}
      >
        {children}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function HowItWorks() {
  const steps = [
    {
      title: 'Crie sua conta',
      text: 'Leva menos de um minuto. Só nome, e-mail e senha — sem cartão.',
    },
    {
      title: 'Cadastre contas e gastos',
      text: 'Adicione suas contas, cartões e lançamentos. Categorias prontas ajudam desde o primeiro dia.',
    },
    {
      title: 'Acompanhe e evolua',
      text: 'Veja relatórios, receba alertas e converse com o assistente para tomar decisões melhores.',
    },
  ]
  return (
    <section className="py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <SectionHeading
          eyebrow="Como funciona"
          title="Comece hoje, em três passos"
        />
        <div className="relative mt-16 grid gap-10 md:grid-cols-3 md:gap-6">
          <div
            aria-hidden="true"
            className="absolute top-7 right-[16%] left-[16%] hidden h-px bg-linear-to-r from-transparent via-primary/40 to-transparent md:block"
          />
          {steps.map((step, i) => (
            <Reveal key={step.title} delay={i * 100} className="text-center">
              <span className="relative mx-auto flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-2 text-xl font-semibold text-primary-foreground shadow-lg shadow-primary/20">
                {i + 1}
              </span>
              <h3 className="mt-6 text-lg font-semibold">{step.title}</h3>
              <p className="mx-auto mt-2 max-w-xs leading-relaxed text-muted-foreground">
                {step.text}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

export function Pricing({ standalone = false }: { standalone?: boolean }) {
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('yearly')
  const yearlyPerMonth = PRICING.yearly / 12
  const savedMonths = Math.round(
    (PRICING.monthly * 12 - PRICING.yearly) / PRICING.monthly,
  )

  const free = [
    'Movimentações e categorias ilimitadas',
    'Limites por categoria e alertas',
    'Relatórios e evolução mensal',
    `Até ${PRICING.free.accounts} contas ou cartões`,
    `Até ${PRICING.free.goals} metas`,
    `${PRICING.free.assistantQuestions} perguntas por mês ao assistente`,
    'Parcelas, fatura do cartão e contas a pagar',
    'Recorrentes e aportes automáticos',
    `${PRICING.free.imports} importação de extrato por mês`,
  ]
  const premium = [
    'Tudo do plano Grátis',
    'Contas e cartões ilimitados',
    'Metas ilimitadas',
    'Importação de extrato sem limite',
    'Assistente sem limite de perguntas',
    'Conta família: até 4 pessoas no mesmo orçamento',
    'Pix, boleto ou cartão',
    'Cancele quando quiser',
  ]

  return (
    <section
      id="precos"
      className={cn(
        'relative scroll-mt-16 overflow-hidden',
        standalone ? 'pb-8' : 'border-y bg-muted/40 py-24 md:py-32',
      )}
    >
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        {!standalone && (
          <SectionHeading
            eyebrow="Preços"
            title="Comece grátis. Evolua quando quiser."
            text="Sem fidelidade e sem letras miúdas. Você pode mudar de plano ou cancelar a qualquer momento."
          />
        )}

        <Reveal className="mt-10 flex justify-center">
          <div
            role="radiogroup"
            aria-label="Período de cobrança"
            className="inline-flex rounded-full border bg-card p-1 shadow-sm"
          >
            {(['monthly', 'yearly'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={cycle === value}
                onClick={() => setCycle(value)}
                className={cn(
                  'flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-all',
                  cycle === value
                    ? 'bg-primary text-primary-foreground shadow'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {value === 'monthly' ? 'Mensal' : 'Anual'}
                {value === 'yearly' && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      cycle === value
                        ? 'bg-primary-foreground/20'
                        : 'bg-accent text-accent-foreground',
                    )}
                  >
                    {savedMonths} meses grátis
                  </span>
                )}
              </button>
            ))}
          </div>
        </Reveal>

        <div className="mx-auto mt-10 grid max-w-4xl items-stretch gap-6 md:grid-cols-2">
          <Reveal className="h-full">
            <div className="flex h-full flex-col rounded-3xl border bg-card p-8">
              <h3 className="text-lg font-semibold">Grátis</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Para organizar o essencial.
              </p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-5xl font-semibold tracking-tight">
                  R$ 0
                </span>
                <span className="text-muted-foreground">/sempre</span>
              </p>
              <PlanList items={free} />
              <Button
                asChild
                size="lg"
                variant="outline"
                className="mt-auto h-12 text-base"
              >
                <Link to="/cadastro">Criar conta grátis</Link>
              </Button>
            </div>
          </Reveal>

          <Reveal delay={100} className="h-full">
            <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-sidebar p-8 text-sidebar-foreground shadow-2xl shadow-primary/20 ring-1 ring-sidebar-primary/40">
              <div
                aria-hidden="true"
                className="absolute -top-24 -right-24 size-64 rounded-full bg-sidebar-primary/30 blur-3xl"
              />
              <div className="relative flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-white">
                  <Crown className="size-5 text-sidebar-primary" />
                  Premium
                </h3>
                <span className="rounded-full bg-sidebar-primary px-3 py-1 text-xs font-semibold text-sidebar">
                  Mais completo
                </span>
              </div>
              <p className="relative mt-1 text-sm text-sidebar-muted">
                Para quem quer controle total, sem limites.
              </p>
              <div className="relative mt-6">
                <p className="flex items-baseline gap-1">
                  <span className="text-5xl font-semibold tracking-tight text-white">
                    {cycle === 'monthly'
                      ? brl(PRICING.monthly)
                      : brl(yearlyPerMonth)}
                  </span>
                  <span className="text-sidebar-muted">/mês</span>
                </p>
                <p className="mt-1 h-5 text-sm text-sidebar-muted">
                  {cycle === 'yearly'
                    ? `${brl(PRICING.yearly)} cobrados uma vez por ano`
                    : 'cobrado todo mês'}
                </p>
              </div>
              <PlanList items={premium} dark />
              <Button
                asChild
                size="lg"
                className="relative mt-auto h-12 bg-sidebar-primary text-base text-sidebar hover:bg-sidebar-primary/90"
              >
                <Link to="/cadastro">
                  Começar agora
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <p className="relative mt-3 text-center text-xs text-sidebar-muted">
                Crie sua conta e assine em Planos · 7 dias para desistir com
                reembolso
              </p>
            </div>
          </Reveal>
        </div>

        {!standalone && (
          <p className="mt-10 text-center text-sm">
            <Link
              to="/precos"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              Comparar os planos em detalhe
              <ArrowRight className="size-4" />
            </Link>
          </p>
        )}
      </div>
    </section>
  )
}

function PlanList({ items, dark }: { items: Array<string>; dark?: boolean }) {
  return (
    <ul className="relative my-8 space-y-3">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3 text-sm">
          <Check
            className={cn(
              'mt-0.5 size-4 shrink-0',
              dark ? 'text-sidebar-primary' : 'text-primary',
            )}
          />
          <span className={dark ? 'text-sidebar-foreground' : undefined}>
            {item}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ */

export interface FaqItem {
  q: string
  a: string
}

const FAQ: Array<FaqItem> = [
  {
    q: 'Preciso conectar minha conta do banco?',
    a: 'Não. No Nummia você registra suas contas e lançamentos do jeito que preferir, sem dar senha ou acesso do banco a ninguém. Você decide o que entra.',
  },
  {
    q: 'Meus dados estão seguros?',
    a: 'Sim. A conexão é sempre criptografada, as senhas são guardadas com hash forte, você pode ativar a verificação em duas etapas e só você acessa os seus dados. Não vendemos informações e seguimos a LGPD.',
  },
  {
    q: 'O plano Grátis é grátis mesmo?',
    a: `Sim, para sempre e sem cartão. Ele tem tudo o que é essencial; os limites são ${PRICING.free.accounts} contas, ${PRICING.free.goals} metas, ${PRICING.free.assistantQuestions} perguntas por mês ao assistente e ${PRICING.free.imports} importação de extrato por mês.`,
  },
  {
    q: 'Como pago o Premium? Posso cancelar?',
    a: 'Você paga com Pix, boleto ou cartão, pelo Asaas. Pode cancelar a qualquer momento na página Planos: o Premium continua até o fim do período já pago. Nos primeiros 7 dias, você pode desistir e receber o valor de volta.',
  },
  {
    q: 'Dá para usar junto com quem divide as contas comigo?',
    a: 'Dá. No Premium você convida até 3 pessoas para o mesmo orçamento. Cada uma entra com o próprio e-mail e senha, todo mundo vê as mesmas contas, metas e lançamentos, e o Nummia mostra quem lançou cada gasto.',
  },
  {
    q: 'Funciona no celular?',
    a: 'Funciona. O Nummia roda no navegador do celular, do tablet e do computador — é só entrar com o seu e-mail e senha.',
  },
  {
    q: 'O assistente substitui um consultor financeiro?',
    a: 'Não. Ele ajuda a entender os seus números e sugere caminhos, mas tem caráter informativo. As decisões são sempre suas.',
  },
]

export function Faq({
  items = FAQ,
  title = 'Perguntas frequentes',
}: {
  items?: Array<FaqItem>
  title?: string
}) {
  return (
    <section id="duvidas" className="scroll-mt-16 py-24 md:py-32">
      <div className="mx-auto max-w-3xl px-4 md:px-6">
        <SectionHeading eyebrow="Dúvidas" title={title} />
        <div className="mt-12 divide-y rounded-2xl border bg-card">
          {items.map((item, i) => (
            <Reveal key={item.q} delay={i * 40}>
              <details className="group px-6 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-medium">
                  {item.q}
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <p className="pb-5 leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </details>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Ficou alguma dúvida? Escreva para{' '}
          <a
            href={`mailto:${LEGAL.contactEmail}`}
            className="font-medium text-primary hover:underline"
          >
            {LEGAL.contactEmail}
          </a>
        </p>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

export function FinalCta() {
  return (
    <section className="px-4 pb-24 md:px-6 md:pb-32">
      <Reveal>
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-sidebar px-6 py-16 text-center text-sidebar-foreground md:px-16 md:py-20">
          <div
            aria-hidden="true"
            className="absolute -top-32 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-sidebar-primary/25 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-40 -right-20 size-80 rounded-full bg-chart-2/25 blur-[90px]"
          />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Daqui a um mês, você vai saber exatamente para onde foi o seu
              dinheiro.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-sidebar-muted">
              Crie sua conta grátis agora e faça o primeiro lançamento em menos
              de dois minutos.
            </p>
            <Button
              asChild
              size="lg"
              className="mt-9 h-12 bg-sidebar-primary px-8 text-base text-sidebar shadow-lg shadow-sidebar-primary/25 hover:bg-sidebar-primary/90"
            >
              <Link to="/cadastro">
                Criar minha conta grátis
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 md:flex-row md:items-start md:justify-between md:px-6">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Controle financeiro pessoal, simples e sem planilhas.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <FooterColumn title="Produto">
            <Link to="/" hash="recursos">
              Recursos
            </Link>
            <Link to="/precos">Preços</Link>
            <Link to="/" hash="duvidas">
              Dúvidas
            </Link>
            {/* O blog é HTML estático, fora da SPA: link comum. */}
            <a href="/blog/">Blog</a>
          </FooterColumn>
          <FooterColumn title="Conta">
            <Link to="/login">Entrar</Link>
            <Link to="/cadastro">Criar conta</Link>
          </FooterColumn>
          <FooterColumn title="Legal">
            <Link to="/termos">Termos de Uso</Link>
            <Link to="/privacidade">Privacidade</Link>
            <a href={`mailto:${LEGAL.contactEmail}`}>Contato</a>
          </FooterColumn>
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground md:px-6">
          © {new Date().getFullYear()} Nummia. Todos os direitos reservados.
        </p>
      </div>
    </footer>
  )
}

function FooterColumn({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div>
      <p className="font-medium">{title}</p>
      <div className="mt-3 flex flex-col gap-2 text-muted-foreground [&_a]:transition-colors [&_a:hover]:text-foreground">
        {children}
      </div>
    </div>
  )
}
