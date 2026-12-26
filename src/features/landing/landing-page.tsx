import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useReducedMotion, useScroll, useTransform } from 'motion/react'
import * as m from 'motion/react-m'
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
  Smartphone,
  Target,
  Users,
  Wallet,
} from 'lucide-react'
import { wakeServer } from '#/api/server-wakeup'
import { Logo } from '#/components/brand/logo'
import { Button } from '#/components/ui/button'
import { PRICING } from '#/features/billing/pricing'
import { LEGAL } from '#/features/legal/legal-info'
import { XraySection } from '#/features/xray/xray-section'
import { usePageMeta } from '#/lib/seo'
import { cn } from '#/lib/utils'
import {
  AnimatedNumber,
  EASE_OUT,
  MotionProvider,
  ScrollProgress,
  WordReveal,
} from './motion'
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

const HIGHLIGHT =
  'bg-linear-to-r from-sidebar-primary via-[oklch(0.85_0.12_175)] to-chart-2 bg-clip-text text-transparent'

export function LandingPage() {
  usePageMeta({ path: '/' })
  // Já acorda a API (Render Free) enquanto o visitante lê a página.
  useEffect(() => {
    void wakeServer()
  }, [])

  return (
    <MotionProvider>
      <div className="min-h-svh bg-background text-foreground">
        <ScrollProgress />
        <Header />
        <main>
          <Hero />
          <TrustStrip />
          <Together />
          <XraySection />
          <Features />
          <Assistant />
          <HowItWorks />
          <Pricing />
          <Faq />
          <FinalCta />
        </main>
        <Footer />
      </div>
    </MotionProvider>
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
  const ref = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  // 0 com o topo da página à vista, 1 quando a abertura sai da tela.
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  })
  const depth = (distance: number) => [0, reduceMotion ? 0 : distance]
  const gridY = useTransform(scrollYProgress, [0, 1], depth(140))
  const glowY = useTransform(scrollYProgress, [0, 1], depth(220))
  const mockupY = useTransform(scrollYProgress, [0, 1], depth(-70))

  return (
    <section
      ref={ref}
      id="topo"
      className="relative isolate overflow-hidden bg-sidebar pt-32 pb-24 text-sidebar-foreground md:pt-40 md:pb-32"
    >
      {/* fundo: grade + brilhos */}
      <m.div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.15]"
        style={{
          y: gridY,
          backgroundImage:
            'linear-gradient(to right, rgb(255 255 255 / 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.14) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage:
            'radial-gradient(ellipse 70% 60% at 50% 30%, black 40%, transparent 100%)',
        }}
      />
      <m.div
        aria-hidden="true"
        style={{ y: glowY }}
        className="absolute -top-40 left-1/2 -z-10 size-[42rem] -translate-x-1/2 rounded-full bg-sidebar-primary/25 blur-[120px]"
      />
      <m.div
        aria-hidden="true"
        style={{ y: glowY }}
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
          <h1 className="mt-6 text-4xl leading-[1.05] font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
            <WordReveal
              delay={0.1}
              words={[
                { text: 'As' },
                { text: 'contas' },
                { text: 'da' },
                { text: 'casa,' },
                { text: 'num', className: HIGHLIGHT },
                { text: 'lugar', className: HIGHLIGHT },
                { text: 'só.', className: HIGHLIGHT },
              ]}
            />
          </h1>
          <Reveal delay={450}>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-sidebar-muted xl:mx-0">
              Você e quem divide as contas com você lançam cada um do seu
              celular e veem o mesmo orçamento: cartões, boletos, gastos e
              metas. Também funciona para quem cuida do dinheiro sozinho.
            </p>
          </Reveal>
          <Reveal delay={570}>
            <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center xl:justify-start">
              <Button
                asChild
                size="lg"
                className="h-12 w-full bg-sidebar-primary px-7 text-base text-sidebar shadow-lg shadow-sidebar-primary/25 hover:bg-sidebar-primary/90 sm:w-auto"
              >
                <Link to="/cadastro" className="group/cta">
                  Começar grátis
                  <ArrowRight className="size-4 transition-transform group-hover/cta:translate-x-1" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-12 w-full px-6 text-base text-sidebar-foreground hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <a href="#raio-x">Fazer o Raio-X do extrato</a>
              </Button>
            </div>
          </Reveal>
          <Reveal delay={690}>
            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-sidebar-muted xl:justify-start">
              {[
                'Grátis para duas pessoas',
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

        <m.div style={{ y: mockupY }} className="xl:pl-4">
          <ProductMockup />
        </m.div>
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
        {items.map(({ icon: Icon, label }, i) => (
          <Reveal
            key={label}
            delay={i * 90}
            className="flex items-center justify-center gap-2.5 text-sm text-muted-foreground"
          >
            <Icon className="size-4.5 shrink-0 text-primary" />
            {label}
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */

/** Conta família: o motivo principal para escolher o Nummia. */
function Together() {
  const items = [
    {
      icon: Users,
      title: 'Convide por link',
      text: 'Mande o convite pelo WhatsApp. A outra pessoa entra com o próprio e-mail e a própria senha.',
    },
    {
      icon: Smartphone,
      title: 'Cada um lança do seu celular',
      text: 'O mercado que um pagou e a luz que o outro pagou caem no mesmo orçamento, com o nome de quem lançou.',
    },
    {
      icon: CalendarClock,
      title: 'Ninguém é pego de surpresa',
      text: 'Fatura, boletos, limites e metas da casa à vista de todos, antes do vencimento.',
    },
  ]
  return (
    <section id="casa" className="scroll-mt-16 border-b py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <SectionHeading
          eyebrow="Para casais e famílias"
          title="Um orçamento só para a casa toda"
          text={`Duas pessoas usam juntas de graça. No Premium, cabem até ${PRICING.premium.people}.`}
        />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={i * 80}>
              <FeatureCard {...item} className="h-full" />
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-8 text-center text-sm text-muted-foreground">
          Quem participa vê todas as contas e lançamentos do orçamento. Dá para
          sair quando quiser.
        </Reveal>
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
                    <m.span
                      key={i}
                      className="flex-1 origin-bottom rounded-t-md bg-linear-to-t from-primary/70 to-chart-2/70 transition-colors duration-500 group-hover:from-primary group-hover:to-chart-2"
                      style={{ height: `${height}%` }}
                      initial={{ scaleY: 0 }}
                      whileInView={{ scaleY: 1 }}
                      viewport={{ once: true }}
                      transition={{
                        type: 'spring',
                        stiffness: 150,
                        damping: 15,
                        delay: 0.25 + i * 0.05,
                      }}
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
              text={`Cada pessoa com o próprio login e o nome de quem lançou em cada gasto. Duas pessoas no Grátis, até ${PRICING.premium.people} no Premium.`}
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
        'group relative overflow-hidden rounded-2xl border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5',
        className,
      )}
    >
      <div className="absolute -top-16 -right-16 size-40 rounded-full bg-primary/5 blur-2xl transition-colors duration-300 group-hover:bg-primary/10" />
      <span className="relative flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground ring-1 ring-primary/10 transition-transform duration-300 ease-out motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-6">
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
        <m.div
          className={cn('h-full origin-left rounded-full', tone)}
          style={{ width: `${Math.min(percent, 100)}%` }}
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.35 }}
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
            {/* a conversa "acontece" quando a seção entra na tela */}
            <m.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.4 }}
              className="space-y-4 pt-5 text-sm"
            >
              <ChatBubble from="user" at={0.3}>
                Onde eu mais gastei este mês?
              </ChatBubble>
              <ChatBubble from="bot" at={1.9}>
                Em novembro você gastou <strong>R$ 5.130</strong>. Principais
                categorias: <strong>Moradia (R$ 1.950)</strong>,{' '}
                <strong>Mercado (R$ 1.330)</strong> e{' '}
                <strong>Lazer (R$ 1.020)</strong>.
              </ChatBubble>
              <ChatBubble from="user" at={2.9}>
                Como estão minhas metas?
              </ChatBubble>
              <ChatBubble from="bot" at={4.5}>
                <strong>Viagem de férias</strong>: R$ 3.200 de R$ 4.800 (67%).
                Guarde <strong>R$ 400 por mês</strong> para cumprir o prazo.
              </ChatBubble>
            </m.div>
            <p className="mt-5 text-center text-[11px] text-muted-foreground">
              Exemplo ilustrativo de conversa
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/** Quanto tempo o assistente fica "digitando" antes de responder (segundos). */
const TYPING = 1

function ChatBubble({
  from,
  at,
  children,
}: {
  from: 'user' | 'bot'
  /** Momento em que a mensagem aparece, em segundos desde o início da conversa. */
  at: number
  children: ReactNode
}) {
  return (
    <div className={cn('relative flex', from === 'user' && 'justify-end')}>
      {from === 'bot' && (
        <m.span
          aria-hidden="true"
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: [0, 1, 1, 0],
              transition: {
                delay: at - TYPING,
                duration: TYPING,
                times: [0, 0.15, 0.85, 1],
              },
            },
          }}
          className="absolute top-0 left-0 flex gap-1 rounded-2xl rounded-bl-md bg-muted px-4 py-3.5"
        >
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              style={{ animationDelay: `${dot * 150}ms` }}
              className="size-1.5 rounded-full bg-muted-foreground motion-safe:animate-bounce"
            />
          ))}
        </m.span>
      )}
      <m.p
        variants={{
          hidden: { opacity: 0, y: 12, scale: 0.94 },
          visible: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: {
              type: 'spring',
              stiffness: 260,
              damping: 22,
              delay: at,
            },
          },
        }}
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed',
          from === 'user'
            ? 'origin-bottom-right rounded-br-md bg-primary text-primary-foreground'
            : 'origin-top-left rounded-bl-md bg-muted [&_strong]:font-semibold [&_strong]:text-foreground',
        )}
      >
        {children}
      </m.p>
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
          <m.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, margin: '0px 0px -20% 0px' }}
            transition={{ duration: 1.2, ease: EASE_OUT, delay: 0.2 }}
            className="absolute top-7 right-[16%] left-[16%] hidden h-px origin-left bg-linear-to-r from-transparent via-primary/40 to-transparent md:block"
          />
          {steps.map((step, i) => (
            <Reveal key={step.title} delay={i * 200} className="text-center">
              <m.span
                initial={{ scale: 0, rotate: -25 }}
                whileInView={{ scale: 1, rotate: 0 }}
                viewport={{ once: true, margin: '0px 0px -20% 0px' }}
                transition={{
                  type: 'spring',
                  stiffness: 240,
                  damping: 14,
                  delay: 0.2 + i * 0.2,
                }}
                className="relative mx-auto flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-chart-2 text-xl font-semibold text-primary-foreground shadow-lg shadow-primary/20"
              >
                {i + 1}
              </m.span>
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
    `Conta família para ${PRICING.free.people} pessoas`,
    'Movimentações e categorias ilimitadas',
    'Limites por categoria e alertas',
    'Relatórios e evolução mensal',
    `Até ${PRICING.free.accounts} contas ou cartões`,
    `Até ${PRICING.free.goals} metas`,
    `${PRICING.free.assistantQuestions} perguntas por mês ao assistente`,
    'Parcelas, fatura do cartão e contas a pagar',
    'Recorrentes e aportes automáticos',
    `${PRICING.free.imports} importações de extrato por mês`,
  ]
  const premium = [
    'Tudo do plano Grátis',
    'Contas e cartões ilimitados',
    'Metas ilimitadas',
    'Importação de extrato sem limite',
    'Assistente sem limite de perguntas',
    `Conta família para até ${PRICING.premium.people} pessoas`,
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
            text={`Toda conta nova começa com ${PRICING.trialDays} dias de Premium grátis, sem cartão. Depois você escolhe: fica no Grátis ou assina.`}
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
                Para organizar o essencial, sozinho ou a dois.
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
                    <AnimatedNumber
                      value={
                        cycle === 'monthly' ? PRICING.monthly : yearlyPerMonth
                      }
                      from={yearlyPerMonth}
                      format={brl}
                      duration={0.5}
                    />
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
                <Link to="/cadastro" className="group/cta">
                  Começar agora
                  <ArrowRight className="size-4 transition-transform group-hover/cta:translate-x-1" />
                </Link>
              </Button>
              <p className="relative mt-3 text-center text-xs text-sidebar-muted">
                {PRICING.trialDays} dias grátis ao criar a conta, sem cartão · 7
                dias para desistir com reembolso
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
    a: `Sim, para sempre e sem cartão. Ele tem tudo o que é essencial; os limites são ${PRICING.free.accounts} contas, ${PRICING.free.goals} metas, ${PRICING.free.people} pessoas na conta família, ${PRICING.free.assistantQuestions} perguntas por mês ao assistente e ${PRICING.free.imports} importações de extrato por mês.`,
  },
  {
    q: 'Dá para testar o Premium antes de pagar?',
    a: `Dá. Toda conta nova começa com ${PRICING.trialDays} dias de Premium, sem pedir cartão. No fim, ela volta sozinha para o Grátis: nada é cobrado e nada do que você lançou é apagado.`,
  },
  {
    q: 'Como pago o Premium? Posso cancelar?',
    a: 'Você paga com Pix, boleto ou cartão, pelo Asaas. Pode cancelar a qualquer momento na página Planos: o Premium continua até o fim do período já pago. Nos primeiros 7 dias, você pode desistir e receber o valor de volta.',
  },
  {
    q: 'Dá para usar junto com quem divide as contas comigo?',
    a: `Dá. No Grátis você convida 1 pessoa para o mesmo orçamento; no Premium, até ${PRICING.premium.people - 1}. Cada uma entra com o próprio e-mail e senha, todo mundo vê as mesmas contas, metas e lançamentos, e o Nummia mostra quem lançou cada gasto.`,
  },
  {
    q: 'Funciona no celular?',
    a: 'Funciona. Você pode usar no navegador ou instalar o app no Android, no iPhone e no computador, direto pelo site. O passo a passo está na página “Baixe o app”, no rodapé.',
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
              <details className="faq-item group px-6 [&_summary::-webkit-details-marker]:hidden">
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
              <Link to="/cadastro" className="group/cta">
                Criar minha conta grátis
                <ArrowRight className="size-4 transition-transform group-hover/cta:translate-x-1" />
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
            Controle financeiro para casais e famílias, simples e sem planilhas.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <FooterColumn title="Produto">
            <Link to="/" hash="recursos">
              Recursos
            </Link>
            <Link to="/raio-x">Raio-X do extrato</Link>
            <Link to="/precos">Preços</Link>
            <Link to="/baixar">Baixe o app</Link>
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
