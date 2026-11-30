import type { ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  LayoutDashboard,
  PieChart,
  Plane,
  Sparkles,
  Target,
  TriangleAlert,
  Wallet,
} from 'lucide-react'

/**
 * Ilustração do painel do Nummia, desenhada em HTML/SVG (sem imagens) para ficar
 * nítida em qualquer tela e acompanhar o tema. Os números são apenas um exemplo.
 */
export function ProductMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[760px]">
      {/* brilho atrás da janela */}
      <div className="absolute -inset-6 rounded-[2rem] bg-linear-to-tr from-sidebar-primary/30 via-chart-2/20 to-transparent blur-2xl" />

      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-background/95 text-foreground shadow-2xl shadow-black/40 ring-1 ring-white/5">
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
              { icon: Bot, label: 'Assistente IA' },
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
              <Kpi label="Saldo total" value="R$ 12.480" />
              <Kpi
                label="Receitas"
                value="R$ 8.200"
                tone="income"
                icon={<ArrowUpRight className="size-3" />}
              />
              <Kpi
                label="Despesas"
                value="R$ 5.130"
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
                      <span
                        className="w-full max-w-3 rounded-t-sm bg-income"
                        style={{ height: `${income}%` }}
                      />
                      <span
                        className="w-full max-w-3 rounded-t-sm bg-expense/80"
                        style={{ height: `${expense}%` }}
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
                  <span className="truncate font-medium">Viagem de férias</span>
                  <span className="text-muted-foreground">68%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full w-[68%] rounded-full bg-linear-to-r from-primary to-chart-2" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* cartões flutuantes */}
      <div className="absolute -top-6 -right-3 hidden w-64 rounded-xl border border-white/10 bg-background/95 p-3 text-foreground shadow-xl backdrop-blur motion-safe:animate-float sm:block lg:-right-10">
        <div className="flex items-start gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="size-3.5" />
          </span>
          <p className="text-xs leading-relaxed">
            <span className="font-medium">Boa notícia:</span> você gastou 18%
            menos com delivery que no mês passado.
          </p>
        </div>
      </div>

      <div className="absolute -bottom-6 -left-3 hidden w-60 rounded-xl border border-white/10 bg-background/95 p-3 text-foreground shadow-xl backdrop-blur motion-safe:animate-float-slow sm:block lg:-left-10">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[oklch(0.95_0.05_85)] text-[oklch(0.55_0.13_70)]">
            <TriangleAlert className="size-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium">Mercado: 82% do limite</p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[82%] rounded-full bg-chart-3" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  tone,
  icon,
}: {
  label: string
  value: string
  tone?: 'income' | 'expense'
  icon?: ReactNode
}) {
  return (
    <div className="rounded-xl border bg-card p-2.5 sm:p-3">
      <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
        {label}
      </p>
      <p className="mt-0.5 flex items-center gap-1 truncate text-sm font-semibold sm:text-base">
        {value}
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
      {slices.map((slice) => {
        const length = (slice.value / 100) * circumference
        const dash = `${length - 1} ${circumference - length + 1}`
        const element = (
          <circle
            key={slice.color}
            cx="18"
            cy="18"
            r="15.9"
            fill="none"
            stroke={slice.color}
            strokeWidth="4.2"
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            strokeLinecap="round"
          />
        )
        offset += length
        return element
      })}
    </svg>
  )
}
