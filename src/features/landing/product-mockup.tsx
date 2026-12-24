import type { PointerEvent, ReactNode } from 'react'
import {
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react'
import type { MotionValue } from 'motion/react'
import * as m from 'motion/react-m'
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  LayoutDashboard,
  PieChart,
  Plane,
  Target,
  TriangleAlert,
  Users,
  Wallet,
} from 'lucide-react'
import { cn } from '#/lib/utils'
import { AnimatedNumber, EASE_OUT } from './motion'

const reais = (value: number) =>
  `R$ ${Math.round(value).toLocaleString('pt-BR')}`

/**
 * Os gráficos só começam depois que a janela termina de subir (segundos). Usam
 * `whileInView` porque no celular a ilustração fica abaixo da primeira tela.
 */
const CHART_DELAY = 0.8
const TILT_SPRING = { stiffness: 120, damping: 18, mass: 0.6 }

/**
 * Ilustração do painel do Nummia, desenhada em HTML/SVG (sem imagens) para ficar
 * nítida em qualquer tela e acompanhar o tema. Os números são apenas um exemplo.
 * Entra em perspectiva, "liga" os gráficos e depois inclina de leve com o mouse.
 */
export function ProductMockup() {
  const reduceMotion = useReducedMotion()
  // Posição do mouse sobre a ilustração, de -0.5 a 0.5 (0 = centro).
  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const x = useSpring(pointerX, TILT_SPRING)
  const y = useSpring(pointerY, TILT_SPRING)
  const rotateY = useTransform(x, [-0.5, 0.5], [-7, 7])
  const rotateX = useTransform(y, [-0.5, 0.5], [5, -5])
  // Os cartões andam mais que a janela, o que dá a sensação de profundidade.
  const nearX = useTransform(x, [-0.5, 0.5], [-18, 18])
  const nearY = useTransform(y, [-0.5, 0.5], [-12, 12])
  const farX = useTransform(x, [-0.5, 0.5], [12, -12])
  const farY = useTransform(y, [-0.5, 0.5], [8, -8])

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType !== 'mouse') return
    const box = event.currentTarget.getBoundingClientRect()
    pointerX.set((event.clientX - box.left) / box.width - 0.5)
    pointerY.set((event.clientY - box.top) / box.height - 0.5)
  }
  const onPointerLeave = () => {
    pointerX.set(0)
    pointerY.set(0)
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[760px]"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {/* brilho atrás da janela */}
      <m.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.4, ease: EASE_OUT, delay: 0.3 }}
        className="absolute -inset-6 rounded-[2rem] bg-linear-to-tr from-sidebar-primary/30 via-chart-2/20 to-transparent blur-2xl"
      />

      <m.div
        initial={{ opacity: 0, y: 70, rotateX: 24, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.2 }}
        style={{ transformPerspective: 1200 }}
      >
        <m.div
          style={{ rotateX, rotateY, transformPerspective: 1200 }}
          className="relative overflow-hidden rounded-2xl border border-white/10 bg-background/95 text-foreground shadow-2xl shadow-black/40 ring-1 ring-white/5"
        >
          {/* barra da janela */}
          <div className="flex items-center gap-2 border-b bg-muted/60 px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-[oklch(0.7_0.18_25)]" />
            <span className="size-2.5 rounded-full bg-[oklch(0.82_0.15_85)]" />
            <span className="size-2.5 rounded-full bg-[oklch(0.72_0.16_150)]" />
            <span className="ml-3 hidden rounded-md bg-background px-3 py-0.5 text-[11px] text-muted-foreground sm:block">
              nummia.app.br/dashboard
            </span>
          </div>

          <div className="flex">
            {/* menu lateral */}
            <aside className="hidden w-36 shrink-0 flex-col gap-1 bg-sidebar p-3 text-[11px] text-sidebar-muted md:flex">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-sidebar-foreground">
                <span className="flex size-5 items-center justify-center rounded-md bg-sidebar-primary text-[10px] font-bold text-sidebar">
                  N
                </span>
                Nummia
              </span>
              {[
                { icon: LayoutDashboard, label: 'Dashboard', active: true },
                { icon: Wallet, label: 'Contas' },
                { icon: PieChart, label: 'Categorias' },
                { icon: Target, label: 'Metas' },
                { icon: Bot, label: 'Assistente' },
              ].map(({ icon: Icon, label, active }) => (
                <span
                  key={label}
                  className={
                    active
                      ? 'flex items-center gap-2 rounded-md bg-sidebar-accent px-2 py-1.5 text-sidebar-foreground'
                      : 'flex items-center gap-2 px-2 py-1.5'
                  }
                >
                  <Icon className="size-3.5" />
                  {label}
                </span>
              ))}
            </aside>

            <div className="min-w-0 flex-1 space-y-3 p-3 sm:p-4">
              {/* indicadores */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <Kpi label="Saldo total" value={12480} />
                <Kpi
                  label="Receitas"
                  value={8200}
                  tone="income"
                  icon={<ArrowUpRight className="size-3" />}
                />
                <Kpi
                  label="Despesas"
                  value={5130}
                  tone="expense"
                  icon={<ArrowDownRight className="size-3" />}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                {/* fluxo de caixa */}
                <div className="rounded-xl border bg-card p-3 sm:col-span-3">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-medium">Fluxo de caixa</span>
                    <span className="text-[10px] text-muted-foreground">
                      últimos 6 meses
                    </span>
                  </div>
                  <div className="flex h-28 items-end justify-between gap-2">
                    {[
                      [62, 48],
                      [70, 52],
                      [58, 55],
                      [76, 50],
                      [68, 44],
                      [84, 47],
                    ].map(([income, expense], i) => (
                      <div
                        key={i}
                        className="flex h-full flex-1 items-end justify-center gap-0.5"
                      >
                        <GrowingBar
                          className="bg-income"
                          height={income}
                          delay={CHART_DELAY + i * 0.07}
                        />
                        <GrowingBar
                          className="bg-expense/80"
                          height={expense}
                          delay={CHART_DELAY + i * 0.07 + 0.05}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* gastos por categoria */}
                <div className="rounded-xl border bg-card p-3 sm:col-span-2">
                  <span className="text-xs font-medium">Gastos do mês</span>
                  <div className="mt-2 flex items-center gap-3">
                    <Donut />
                    <ul className="space-y-1 text-[10px] text-muted-foreground">
                      <Legend color="bg-chart-1" label="Moradia" />
                      <Legend color="bg-chart-2" label="Mercado" />
                      <Legend color="bg-chart-3" label="Lazer" />
                      <Legend color="bg-chart-4" label="Outros" />
                    </ul>
                  </div>
                </div>
              </div>

              {/* meta */}
              <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Plane className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium">
                      Viagem de férias
                    </span>
                    <span className="text-muted-foreground">68%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <m.div
                      className="h-full w-[68%] origin-left rounded-full bg-linear-to-r from-primary to-chart-2"
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true }}
                      transition={{
                        duration: 1,
                        ease: EASE_OUT,
                        delay: CHART_DELAY + 0.4,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </m.div>
      </m.div>

      {/* cartões flutuantes */}
      <FloatingCard
        x={nearX}
        y={nearY}
        delay={1.3}
        className="-top-6 -right-3 hidden w-64 2xl:-right-10"
      >
        <div className="rounded-xl border border-white/10 bg-background/95 p-3 text-foreground shadow-xl backdrop-blur motion-safe:animate-float">
          <div className="flex items-start gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Users className="size-3.5" />
            </span>
            <p className="text-xs leading-relaxed">
              <span className="font-medium">Ana</span> lançou Mercado, R$ 187.
              <br />
              <span className="font-medium">Bruno</span> pagou a conta de luz.
            </p>
          </div>
        </div>
      </FloatingCard>

      <FloatingCard
        x={farX}
        y={farY}
        delay={1.6}
        className="-bottom-6 -left-3 hidden w-60 lg:-left-10"
      >
        <div className="rounded-xl border border-white/10 bg-background/95 p-3 text-foreground shadow-xl backdrop-blur motion-safe:animate-float-slow">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[oklch(0.95_0.05_85)] text-[oklch(0.55_0.13_70)]">
              <TriangleAlert className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium">Mercado: 82% do limite</p>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                <m.div
                  className="h-full w-[82%] origin-left rounded-full bg-chart-3"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, ease: EASE_OUT, delay: 1.9 }}
                />
              </div>
            </div>
          </div>
        </div>
      </FloatingCard>
    </div>
  )
}

/** Cartão que "salta" para fora da janela e acompanha o mouse em outra velocidade. */
function FloatingCard({
  x,
  y,
  delay,
  className,
  children,
}: {
  x: MotionValue<number>
  y: MotionValue<number>
  delay: number
  className: string
  children: ReactNode
}) {
  return (
    <m.div
      style={{ x, y }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 18, delay }}
      className={cn('absolute sm:block', className)}
    >
      {children}
    </m.div>
  )
}

function GrowingBar({
  height,
  delay,
  className,
}: {
  height: number
  delay: number
  className: string
}) {
  return (
    <m.span
      className={cn('w-full max-w-3 origin-bottom rounded-t-sm', className)}
      style={{ height: `${height}%` }}
      initial={{ scaleY: 0 }}
      whileInView={{ scaleY: 1 }}
      viewport={{ once: true }}
      transition={{ type: 'spring', stiffness: 170, damping: 16, delay }}
    />
  )
}

function Kpi({
  label,
  value,
  tone,
  icon,
}: {
  label: string
  value: number
  tone?: 'income' | 'expense'
  icon?: ReactNode
}) {
  return (
    <div className="rounded-xl border bg-card p-2.5 sm:p-3">
      <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
        {label}
      </p>
      <p className="mt-0.5 flex items-center gap-1 truncate text-sm font-semibold sm:text-base">
        <AnimatedNumber
          value={value}
          format={reais}
          delay={CHART_DELAY - 0.3}
        />
        {icon && (
          <span className={tone === 'income' ? 'text-income' : 'text-expense'}>
            {icon}
          </span>
        )}
      </p>
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={`size-2 rounded-full ${color}`} />
      {label}
    </li>
  )
}

/** Rosca simples em SVG: cada fatia é um traço do círculo. */
function Donut() {
  const slices = [
    { value: 38, color: 'var(--chart-1)' },
    { value: 26, color: 'var(--chart-2)' },
    { value: 20, color: 'var(--chart-3)' },
    { value: 16, color: 'var(--chart-4)' },
  ]
  const circumference = 2 * Math.PI * 15.9
  let offset = 0
  return (
    <svg viewBox="0 0 36 36" className="size-16 shrink-0 -rotate-90">
      {slices.map((slice, i) => {
        const length = (slice.value / 100) * circumference
        const dash = `${length - 1} ${circumference - length + 1}`
        const element = (
          <m.circle
            key={slice.color}
            cx="18"
            cy="18"
            r="15.9"
            fill="none"
            stroke={slice.color}
            strokeWidth="4.2"
            strokeDashoffset={-offset}
            strokeLinecap="round"
            initial={{ strokeDasharray: `0 ${circumference}`, opacity: 0 }}
            whileInView={{ strokeDasharray: dash, opacity: 1 }}
            viewport={{ once: true }}
            transition={{
              duration: 0.6,
              ease: EASE_OUT,
              delay: CHART_DELAY + i * 0.15,
              opacity: { duration: 0.01, delay: CHART_DELAY + i * 0.15 },
            }}
          />
        )
        offset += length
        return element
      })}
    </svg>
  )
}
