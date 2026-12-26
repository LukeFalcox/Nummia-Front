import type { Investment, InvestmentType } from '#/api/types'
import { duration, monthsBetween } from '#/features/goals/simulate'
import { MARKET } from '#/features/investments/calculators'
import {
  investmentSubtypeLabel,
  investmentTypeLabel,
  rateLabel,
} from '#/features/investments/investment-labels'
import {
  FII_TYPE_LABELS,
  allocation,
  fiiType,
} from '#/features/investments/fiis'
import type { FiiType } from '#/features/investments/fiis'
import { FII_TYPES_DATE } from '#/features/investments/fii-types'
import type {
  FixedIncomeItem,
  GoalReport,
  GoalTarget,
  PortfolioReport,
} from '#/features/investments/portfolio-report'
import {
  BRAND,
  INK,
  LINE,
  MARGIN,
  MUTED,
  ReportDocument,
  WIDTH,
} from '#/features/reports/pdf-document'
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatMonth,
  formatPercent,
  parseISODate,
  shiftYearMonth,
} from '#/lib/utils'

/** Este arquivo (com o jsPDF) só é baixado quando a pessoa pede o PDF. */

const TRACK = '#e3eaeb'
const INVESTED = '#0a8fd1'
const EARNED = '#008b5e'
const FORECAST = '#8fd0b5'

/**
 * As cores das classes na tela (investment-labels.ts), em hexadecimal. Os fundos imobiliários
 * ficam com o azul dos fundos, onde a B3 os coloca; os outros fundos vão para o anil.
 */
const CLASS_COLORS: Record<InvestmentType | 'FII', string> = {
  FIXED_INCOME: '#008b5e',
  FII: '#0a8fd1',
  MUTUAL_FUND: '#33508f',
  EQUITY: '#e49e22',
  ETF: '#9163d5',
  SECURITY: '#e85854',
  COE: '#40b1b7',
  CRYPTO: '#f59e0b',
  OTHER: '#94a3b8',
}

/** Tons do azul dos fundos imobiliários. */
const FII_COLORS: Record<FiiType, string> = {
  brick: '#075f8c',
  paper: '#3ea6dc',
  funds: '#8accec',
  hybrid: '#c3e4f5',
  unknown: '#b4bfc7',
}

const MAX_ASSETS = 15

const fullDate = (iso: string) =>
  formatDate(iso, { day: '2-digit', month: '2-digit', year: 'numeric' })

/** "dez/27" */
const shortMonth = (month: string) =>
  `${formatMonth(month, 'short')}/${month.slice(2, 4)}`

/** Sem arredondar para cima: 99,9% ainda não é a meta cumprida. */
const share = (value: number, total: number) =>
  total > 0 ? Math.floor((value / total) * 100 + 1e-9) : 0

// ---------- Gráficos ----------

interface Bar {
  label: string
  parts: Array<{ value: number; color: string }>
}

/** Fim de escala redondo (1, 2, 2,5 ou 5 vezes uma potência de 10). */
function niceMax(value: number) {
  const power = 10 ** Math.floor(Math.log10(value))
  return (
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * power >= value)! * power
  )
}

function legend(doc: ReportDocument, items: Array<[string, string]>) {
  let x = MARGIN
  for (const [label, color] of items) {
    doc.pdf.setFillColor(color).rect(x, doc.y - 1.6, 2.6, 2.6, 'F')
    doc.text(label, x + 4, doc.y + 0.6, { size: 8.5, color: MUTED })
    x += doc.pdf.getTextWidth(label) + 10
  }
  doc.y += 5
}

function barChart(
  doc: ReportDocument,
  bars: Array<Bar>,
  { height, target }: { height: number; target?: number },
) {
  const left = MARGIN + 20
  const width = WIDTH - 20
  const base = doc.y + 3 + height
  const totals = bars.map((b) => b.parts.reduce((sum, p) => sum + p.value, 0))
  const max = niceMax(Math.max(...totals, target ?? 0) || 1)

  doc.pdf.setDrawColor(LINE).setLineWidth(0.2)
  for (const step of [0, 0.5, 1]) {
    const y = base - height * step
    doc.pdf.line(left, y, left + width, y)
    doc.text(formatCompactCurrency(max * step), left - 2, y + 1, {
      size: 7.5,
      color: MUTED,
      align: 'right',
    })
  }
  const slot = width / bars.length
  const bar = Math.min(9, slot * 0.6)
  const everyLabel = Math.ceil(bars.length / 13)
  bars.forEach((b, i) => {
    const center = left + slot * (i + 0.5)
    let y = base
    for (const part of b.parts) {
      const size = (part.value / max) * height
      if (size <= 0) continue
      // Um respiro entre as partes empilhadas.
      const gap = y < base && size > 0.8 ? 0.4 : 0
      doc.pdf
        .setFillColor(part.color)
        .rect(center - bar / 2, y - size, bar, size - gap, 'F')
      y -= size
    }
    // De trás para frente, para o último ponto (o prazo) sempre ter nome.
    if ((bars.length - 1 - i) % everyLabel === 0)
      doc.text(b.label, center, base + 5, {
        size: 7.5,
        color: MUTED,
        align: 'center',
      })
  })
  if (target) {
    const y = base - (target / max) * height
    doc.pdf
      .setDrawColor(INK)
      .setLineWidth(0.35)
      .setLineDashPattern([1.4, 1.2], 0)
      .line(left, y, left + width, y)
      .setLineDashPattern([], 0)
    doc.text(`Meta: ${formatCompactCurrency(target)}`, left + 1, y - 1.4, {
      size: 8,
      bold: true,
    })
  }
  doc.y = base + 10
}

// ---------- Seções ----------

function drawAllocation(doc: ReportDocument, report: PortfolioReport) {
  const total = report.summary.totalBalance
  const slices = allocation(report.investments)
  const rows = slices.reduce((sum, s) => sum + 7 + s.parts.length * 5.5, 0)
  const size = Math.max(50, rows)
  doc.section('Divisão da carteira', size)
  const center: [number, number] = [MARGIN + 25, doc.y + size / 2]
  const gap = slices.length > 1 ? 0.004 : 0
  const arc = (from: number, balance: number): [number, number] => [
    from + gap / 2,
    Math.max(from + gap / 2, from + balance / total - gap / 2),
  ]
  const labelX = MARGIN + 58
  const row = (
    label: string,
    balance: number,
    color: string,
    y: number,
    child = false,
  ) => {
    const style = child ? { size: 9, color: MUTED } : { size: 10 }
    const x = labelX + (child ? 6 : 0)
    const box = child ? 2.4 : 3
    doc.pdf.setFillColor(color).rect(x, y - box + 0.3, box, box, 'F')
    doc.text(label, x + box + 3, y, { ...style, maxWidth: 50 })
    doc.text(formatCurrency(balance), labelX + 88, y, {
      ...style,
      align: 'right',
    })
    doc.text(formatPercent((balance / total) * 100, 1), MARGIN + WIDTH - 2, y, {
      ...style,
      bold: !child,
      align: 'right',
    })
  }

  let from = 0
  let y = center[1] - rows / 2 + 4.5
  for (const s of slices) {
    const color = CLASS_COLORS[s.kind]
    doc.ring(center, [13, 19], arc(from, s.balance), color)
    row(s.label, s.balance, color, y)
    y += s.parts.length > 0 ? 6 : 7
    // Os fundos imobiliários abrem em um segundo anel, por tipo.
    let start = from
    for (const part of s.parts) {
      const shade = FII_COLORS[part.type]
      doc.ring(center, [19.8, 24.5], arc(start, part.balance), shade)
      row(part.label, part.balance, shade, y, true)
      y += 5.5
      start += part.balance / total
    }
    if (s.parts.length > 0) y += 1
    from += s.balance / total
  }
  doc.text(formatCompactCurrency(total), center[0], center[1] + 1.5, {
    size: 10,
    bold: true,
    align: 'center',
  })
  doc.y += size
}

/** "em abril de 2032 (5 anos e 4 meses), aos 25 anos" */
function arrival(months: number, report: PortfolioReport) {
  const month = shiftYearMonth(report.today.slice(0, 7), months)
  const age = report.birth
    ? Math.floor(
        monthsBetween(
          parseISODate(report.birth),
          parseISODate(`${month}-${report.today.slice(8)}`),
        ) / 12,
      )
    : undefined
  return `em ${formatMonth(month)} (${duration(months)})${age !== undefined ? `, aos ${age} anos` : ''}`
}

const targetText = (t: GoalTarget) =>
  t.kind === 'balance'
    ? `ter ${formatCurrency(t.target)}`
    : `receber ${formatCurrency(t.target)} por mês`

function drawGauge(doc: ReportDocument, t: GoalTarget, x: number) {
  const center: [number, number] = [x + 17, doc.y + 17]
  const percent =
    t.current === undefined ? undefined : share(t.current, t.target)
  doc.ring(center, [11.5, 16], [0, 1], TRACK)
  doc.ring(
    center,
    [11.5, 16],
    [0, Math.min(1, (t.current ?? 0) / t.target)],
    BRAND,
  )
  doc.text(
    percent === undefined
      ? '-'
      : percent > 999
        ? '+999%'
        : percent === 0 && t.current
          ? '<1%'
          : `${percent}%`,
    center[0],
    center[1] + 1.8,
    { size: 13, bold: true, align: 'center' },
  )
  const textX = x + 38
  const maxWidth = WIDTH / 2 - 40
  const lines: Array<
    [string, { size: number; bold?: boolean; color?: string }]
  > = [
    [
      t.kind === 'balance' ? 'Patrimônio' : 'Renda por mês',
      { size: 8.5, color: MUTED },
    ],
    [
      t.current === undefined ? 'Sem proventos' : formatCurrency(t.current),
      { size: 13, bold: true },
    ],
    [`de ${formatCurrency(t.target)}`, { size: 9, color: MUTED }],
    [
      t.current === undefined
        ? 'Importe a Movimentação da B3'
        : t.current >= t.target
          ? 'Alvo atingido'
          : `faltam ${formatCurrency(t.target - t.current)}`,
      { size: 9, color: MUTED },
    ],
  ]
  let y = doc.y + 8
  for (const [text, style] of lines) {
    doc.text(text, textX, y, { ...style, maxWidth })
    y += style.bold ? 5.5 : 6
  }
}

function drawGoal(
  doc: ReportDocument,
  { goal, monthsLeft, targets }: GoalReport,
  report: PortfolioReport,
) {
  const overdue = goal.deadline && goal.deadline < report.today
  doc.section(
    `Sua meta: ${goal.name}`,
    70,
    goal.deadline
      ? `Prazo: ${formatMonth(goal.deadline.slice(0, 7))}${
          monthsLeft !== undefined
            ? ` (faltam ${duration(monthsLeft)})`
            : overdue
              ? ' (já passou)'
              : ''
        }`
      : undefined,
  )
  targets.forEach((t, i) => drawGauge(doc, t, MARGIN + (i * WIDTH) / 2))
  doc.y += 39

  const open = targets.filter((t) => !(t.current && t.current >= t.target))
  if (open.length === 0) {
    doc.note('Você já chegou lá. Parabéns!', { size: 9.5, color: INK })
    return
  }
  const lines: Array<string> = []
  const contribution = report.monthly
    ? `investindo ${formatCurrency(report.monthly)} por mês`
    : 'sem novos aportes'
  for (const t of open) {
    if (t.neededBalance === undefined) continue
    lines.push(
      t.months === undefined
        ? `Para ${targetText(t)}: ${contribution}, não chega em 60 anos.`
        : `Para ${targetText(t)}: ${contribution}, você chega ${t.months === 0 ? 'agora' : arrival(t.months, report)}.`,
    )
    if (t.monthlyNeeded)
      lines.push(
        `Para cumprir no prazo, invista ${formatCurrency(t.monthlyNeeded)} por mês${
          t.kind === 'income'
            ? `, até juntar ${formatCurrency(t.neededBalance)}`
            : ''
        }.`,
      )
  }
  const projected = open.filter((t) => t.atDeadline !== undefined)
  if (projected.length > 0)
    lines.push(
      `No fim do prazo, ${contribution}: ${projected
        .map((t) =>
          t.kind === 'balance'
            ? `${formatCurrency(t.atDeadline!)} investidos (${share(t.atDeadline!, t.target)}% do alvo)`
            : `${formatCurrency(t.atDeadline!)} de renda por mês (${share(t.atDeadline!, t.target)}% do alvo)`,
        )
        .join(' e ')}.`,
    )
  for (const line of lines) doc.note(line, { size: 9.5, color: INK })
  if (!report.projection?.rate)
    doc.note(
      'Esta conta não inclui rendimento: faltam os proventos da B3 ou a taxa dos títulos de renda fixa.',
    )
}

function drawProjection(doc: ReportDocument, report: PortfolioReport) {
  const p = report.projection
  if (!p) return
  // Com o alvo já atingido, a linha da meta não diz nada.
  const target =
    report.goals.length === 1 ? report.goals[0].goal.targetAmount : 0
  const last = p.points[p.points.length - 1]
  doc.section(
    'Juros compostos na sua carteira',
    84,
    `${report.monthly ? `Investindo ${formatCurrency(report.monthly)} por mês` : 'Sem novos aportes'} e reinvestindo tudo o que ela rende.`,
  )
  doc.y += 1
  legend(doc, [
    [report.monthly ? 'Saldo de hoje + aportes' : 'Saldo de hoje', INVESTED],
    ['Rendimento', EARNED],
  ])
  const start = report.today.slice(0, 7)
  barChart(
    doc,
    p.points.map((point) => ({
      label:
        point.month === 0
          ? 'Hoje'
          : shortMonth(shiftYearMonth(start, point.month)),
      parts: [
        { value: point.invested, color: INVESTED },
        { value: point.balance - point.invested, color: EARNED },
      ],
    })),
    {
      height: 52,
      target: target > report.summary.totalBalance ? target : undefined,
    },
  )
  doc.note(
    `Depois de ${duration(last.month)}: ${formatCurrency(last.balance)}, sendo ${formatCurrency(last.balance - last.invested)} de rendimento. Em dinheiro de hoje, compra o mesmo que ${formatCurrency(p.presentValue)}.`,
    { size: 9.5, color: INK },
  )
  doc.note(
    `A conta usa ${formatPercent(p.rate, 2)} ao mês sobre a carteira toda${
      p.dividendRate > 0 && p.rate - p.dividendRate > 0.005
        ? ` (${formatPercent(p.dividendRate, 2)} de proventos e ${formatPercent(p.rate - p.dividendRate, 2)} da renda fixa)`
        : ''
    }, antes do imposto. Não conta alta nem queda no preço de ações, FIIs e fundos.${
      p.idleFixedIncome > 0
        ? ` ${formatCurrency(p.idleFixedIncome)} em renda fixa sem taxa informada entram sem render, então o resultado tende a ser maior.`
        : ''
    }`,
  )
}

function drawIncome(doc: ReportDocument, report: PortfolioReport) {
  const { income } = report
  if (!income) return
  doc.section(
    'Proventos',
    76,
    `Dividendos, JCP e rendimentos da planilha de Movimentação da B3, até ${fullDate(income.to!)}.`,
  )
  doc.y += 1
  legend(doc, [
    ['Recebido', EARNED],
    ...(income.forecast.length > 0
      ? ([['Estimativa', FORECAST]] as Array<[string, string]>)
      : []),
  ])
  barChart(
    doc,
    [
      ...income.months.map((m) => ({
        label: shortMonth(m.month),
        parts: [{ value: m.amount, color: EARNED }],
      })),
      ...income.forecast.map((m) => ({
        label: shortMonth(m.month),
        parts: [{ value: m.amount, color: FORECAST }],
      })),
    ],
    { height: 42 },
  )
  if (income.forecast.length > 0)
    doc.note(
      `Estimativa dos próximos meses: ${formatCurrency(income.forecast.reduce((sum, m) => sum + m.amount, 0))}, pelo que cada ativo já pagou por cota. O valor real pode ser outro.`,
    )
  const paying = income.assets.filter(
    (a) => a.quantity > 0 || a.last12Months > 0,
  )
  const assets = paying.slice(0, MAX_ASSETS)
  if (assets.length === 0) return
  doc.ensure(21)
  doc.y += 2
  doc.table(
    [
      { title: 'Ativo', width: 58 },
      { title: 'Quantidade', width: 26, align: 'right' },
      { title: 'Preço médio', width: 30, align: 'right' },
      { title: 'Últimos 12 meses', width: 32, align: 'right' },
      { title: 'Total recebido', width: 32, align: 'right' },
    ],
    assets.map((a) => [
      a.ticker ?? a.name,
      a.ticker && a.quantity > 0
        ? a.quantity.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
        : '-',
      a.averagePrice !== undefined ? formatCurrency(a.averagePrice) : '-',
      formatCurrency(a.last12Months),
      formatCurrency(a.total),
    ]),
  )
  if (paying.length > assets.length) {
    const others = paying.length - assets.length
    doc.y += 1
    doc.note(`E mais ${others} ${others === 1 ? 'ativo' : 'ativos'} no app.`)
  }
}

function drawFixedIncome(
  doc: ReportDocument,
  title: string,
  note: string,
  items: Array<FixedIncomeItem>,
) {
  if (items.length === 0) return
  doc.section(title, 21, note)
  doc.table(
    [
      { title: 'Título', width: 62 },
      { title: 'Rentabilidade', width: 34 },
      { title: 'Vencimento', width: 24 },
      { title: 'Hoje', width: 28, align: 'right' },
      { title: 'No vencimento', width: 30, align: 'right' },
    ],
    items.map(({ investment: i, annualRate, atMaturity }) => [
      i.name,
      rateLabel(i.annualRate, i.rateType) ??
        (annualRate !== undefined ? 'Selic' : 'não informada'),
      i.dueDate ? fullDate(i.dueDate) : '-',
      formatCurrency(i.balance),
      atMaturity !== undefined ? formatCurrency(atMaturity) : '-',
    ]),
  )
}

/** Rendimento líquido lado a lado: põe Tesouro, CDB e LCI/LCA na mesma régua. */
function drawNetRates(doc: ReportDocument, report: PortfolioReport) {
  const items = [...report.treasury, ...report.bank]
    .filter((i) => i.netRate !== undefined)
    .sort((a, b) => b.netRate! - a.netRate!)
    .slice(0, MAX_ASSETS)
  if (items.length < 2) return
  doc.section(
    'Quanto cada título rende em 12 meses',
    items.length * 7,
    'Já sem imposto e taxa da B3, com as taxas de mercado de hoje.',
  )
  const left = MARGIN + 66
  const width = WIDTH - 66 - 18
  const max = Math.max(...items.map((i) => i.netRate!)) || 1
  for (const { investment, netRate } of items) {
    doc.ensure(7)
    doc.text(investment.name, MARGIN, doc.y + 3.6, { size: 9, maxWidth: 63 })
    const size = Math.max(0.4, (netRate! / max) * width)
    doc.pdf.setFillColor(EARNED).rect(left, doc.y + 0.8, size, 4, 'F')
    doc.text(formatPercent(netRate!, 2), left + size + 2, doc.y + 3.9, {
      size: 9,
      bold: true,
    })
    doc.y += 7
  }
}

function investmentKind(i: Investment) {
  const type = fiiType(i)
  if (type) return FII_TYPE_LABELS[type].one
  return investmentSubtypeLabel(i.subtype) ?? investmentTypeLabel(i.type)
}

function drawInvestments(doc: ReportDocument, report: PortfolioReport) {
  doc.section('Todos os investimentos', 21)
  doc.table(
    [
      { title: 'Investimento', width: 62 },
      { title: 'Tipo', width: 36 },
      { title: 'Saldo', width: 30, align: 'right' },
      { title: 'Parte', width: 18, align: 'right' },
      { title: 'Rendimento', width: 32, align: 'right' },
    ],
    report.investments.map((i) => [
      i.code && !i.name.includes(i.code) ? `${i.code} - ${i.name}` : i.name,
      investmentKind(i),
      formatCurrency(i.balance),
      formatPercent((i.balance / report.summary.totalBalance) * 100, 1),
      i.profit === undefined
        ? '-'
        : `${i.profit < 0 ? '-' : '+'} ${formatCurrency(Math.abs(i.profit))}`,
    ]),
  )
}

function drawNotes(doc: ReportDocument, report: PortfolioReport) {
  const has = (source: string) =>
    report.investments.some((i) => i.source === source)
  const fixedIncome = report.treasury.length + report.bank.length > 0
  const notes = [
    'As projeções são simulações com as taxas de hoje repetidas até o fim. Não são promessa de rendimento nem recomendação de investimento.',
    has('B3') &&
      'Os saldos da B3 são os do dia da última planilha de Posição importada.',
    has('MANUAL') &&
      'O que foi lançado à mão ou veio do extrato do banco vale o último saldo registrado no Nummia.',
    `Taxas de mercado usadas (${MARKET.date}): Selic de ${formatPercent(MARKET.selic, 2)}, CDI de ${formatPercent(MARKET.cdi, 2)} e inflação (IPCA) de ${formatPercent(MARKET.inflation, 2)} ao ano.`,
    fixedIncome &&
      'Imposto de renda: o Nummia não sabe o dia de cada aplicação, então conta o prazo a partir de hoje, o que pode dar um imposto maior que o real (22,5% a 15%). Quando o valor aplicado não foi informado, falta descontar o imposto do que já rendeu.',
    report.treasury.length > 0 &&
      'Tesouro Direto: desconta a taxa da B3 de 0,20% ao ano, que no Tesouro Selic só vale para o que passa de R$ 10 mil. Prefixado e IPCA+ vendidos antes do vencimento podem valer mais ou menos.',
    report.bank.some(({ investment: i }) =>
      /^LC[IA]\b/i.test(i.subtype ?? i.name),
    ) &&
      `LCI e LCA emitidas até 31/12/2026 são isentas de imposto; as emitidas depois pagam 5%.${report.today >= '2027-01-01' ? ' Como o Nummia não sabe a data de emissão, a conta desconta os 5%.' : ''}`,
    report.investments.some(fiiType) &&
      `Fundos imobiliários: o tipo vem da composição que cada fundo informou à CVM (${formatMonth(FII_TYPES_DATE)}). É tijolo com pelo menos dois terços em imóveis, papel com dois terços em títulos como CRI, fundo de fundos com dois terços em cotas de outros FIIs, e híbrido se nenhum chega a isso. Os que não estão na lista aparecem como não classificados.`,
  ].filter((n) => typeof n === 'string')
  doc.section('Como as contas foram feitas', 20)
  for (const note of notes) doc.note(note)
}

export function portfolioPdf(report: PortfolioReport, name?: string): Blob {
  const { summary, income } = report
  const doc = new ReportDocument()
  doc.header('Relatório da carteira', name)
  doc.y += 6
  doc.text(`Dados do Nummia em ${fullDate(report.today)}`, MARGIN, doc.y, {
    color: MUTED,
  })
  doc.y += 5
  const knownProfit = summary.profitPercent !== undefined
  doc.tiles([
    {
      label: 'Patrimônio investido',
      value: formatCurrency(summary.totalBalance),
      hint: `${summary.count} ${summary.count === 1 ? 'investimento' : 'investimentos'}`,
    },
    {
      label: 'Rendimento',
      value: knownProfit
        ? `${summary.profit < 0 ? '-' : '+'} ${formatCurrency(Math.abs(summary.profit))}`
        : '-',
      hint: knownProfit
        ? `${formatPercent(summary.profitPercent!, 2)} sobre ${formatCurrency(summary.totalInvested)} aplicados`
        : 'Sem o valor aplicado',
    },
    ...(income
      ? [
          {
            label: 'Proventos por mês',
            value: formatCurrency(income.monthlyAverage ?? 0),
            hint: 'Média mensal, de até 12 meses',
          },
          {
            label: 'Proventos em 12 meses',
            value: formatCurrency(income.last12Months),
          },
        ]
      : []),
  ])
  doc.y += 2
  if (summary.totalBalance > 0) drawAllocation(doc, report)
  for (const goal of report.goals) drawGoal(doc, goal, report)
  drawProjection(doc, report)
  drawIncome(doc, report)
  drawFixedIncome(
    doc,
    'Tesouro Direto',
    'O valor no vencimento já desconta o imposto e a taxa da B3.',
    report.treasury,
  )
  drawFixedIncome(
    doc,
    'CDB, LCI e LCA',
    'O valor no vencimento já desconta o imposto.',
    report.bank,
  )
  drawNetRates(doc, report)
  if (summary.totalBalance > 0) drawInvestments(doc, report)
  drawNotes(doc, report)
  doc.footers()
  return doc.pdf.output('blob')
}
