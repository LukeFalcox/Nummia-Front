import type { CategoryComparison } from '#/api/types'
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatMonth,
} from '#/lib/utils'
import {
  BRAND,
  LINE,
  MARGIN,
  MUTED,
  ReportDocument,
  WIDTH,
} from './pdf-document'
import type { Column } from './pdf-document'
import { changeLabel, reportTotals } from './report'
import type { MonthReport } from './report'

/** Este arquivo (com o jsPDF) só é baixado quando a pessoa pede o PDF. */

const INCOME = '#1f9d63'
const EXPENSE = '#d6453f'

function drawEvolution(doc: ReportDocument, report: MonthReport) {
  const height = 48
  const left = MARGIN + 18
  const width = WIDTH - 18
  const top = doc.y + 6
  const base = top + height
  const max =
    Math.max(...report.evolution.flatMap((m) => [m.income, m.expense])) || 1

  let x = MARGIN + WIDTH - 44
  for (const [label, color] of [
    ['Receitas', INCOME],
    ['Despesas', EXPENSE],
  ]) {
    doc.pdf.setFillColor(color).rect(x, doc.y - 1.6, 2.6, 2.6, 'F')
    doc.text(label, x + 4, doc.y + 0.6, { size: 8.5, color: MUTED })
    x += 23
  }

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
  const slot = width / report.evolution.length
  const bar = Math.min(4.5, slot * 0.35)
  report.evolution.forEach((m, i) => {
    const center = left + slot * (i + 0.5)
    for (const [value, color, start] of [
      [m.income, INCOME, center - bar - 0.3],
      [m.expense, EXPENSE, center + 0.3],
    ] as const) {
      const size = (value / max) * height
      if (size > 0)
        doc.pdf.setFillColor(color).rect(start, base - size, bar, size, 'F')
    }
    doc.text(formatMonth(m.month, 'short'), center, base + 5, {
      size: 7.5,
      color: MUTED,
      align: 'center',
    })
  })
  doc.y = base + 11
}

function changeRows(categories: Array<CategoryComparison>) {
  return categories.map((c) => [
    c.name,
    formatCurrency(c.previous),
    formatCurrency(c.current),
    `${c.difference > 0 ? '+' : '-'} ${formatCurrency(Math.abs(c.difference))}`,
    changeLabel(c),
  ])
}

/** `scope`: de quem são os números, quando a conta família está filtrada. */
export function reportPdf(
  report: MonthReport,
  name?: string,
  scope?: string,
): Blob {
  const doc = new ReportDocument()
  const title = `Relatório de ${formatMonth(report.month)}`
  doc.header(title, name)
  if (scope) {
    doc.y += 6
    doc.text(scope, MARGIN, doc.y, { size: 10.5, bold: true, color: BRAND })
  }
  if (report.inProgress) {
    doc.y += 6
    doc.text(
      'O mês ainda não acabou. A comparação usa o mês anterior inteiro.',
      MARGIN,
      doc.y,
      { size: 9, color: MUTED },
    )
  }
  doc.y += 6
  doc.tiles(reportTotals(report))

  const previous = formatMonth(report.comparison.previousMonth, 'short')
  const current = formatMonth(report.month, 'short')
  const changes: Array<Column> = [
    { title: 'Categoria', width: 58 },
    { title: previous, width: 30, align: 'right' },
    { title: current, width: 30, align: 'right' },
    { title: 'Diferença', width: 34, align: 'right' },
    { title: 'Variação', width: 26, align: 'right' },
  ]
  if (report.hasPrevious) {
    doc.section('Categorias que subiram', 14)
    if (report.rises.length) doc.table(changes, changeRows(report.rises))
    else doc.paragraph('Nenhuma categoria subiu em relação ao mês anterior.')
    if (report.falls.length) {
      doc.section('Categorias que caíram', 14)
      doc.table(changes, changeRows(report.falls))
    }
  }

  doc.section(
    'Gastos fora do padrão',
    14,
    'Bem acima da média da categoria nos 3 meses anteriores.',
  )
  if (report.anomalies.length)
    doc.table(
      [
        { title: 'Data', width: 24 },
        { title: 'Descrição', width: 62 },
        { title: 'Categoria', width: 36 },
        { title: 'Valor', width: 28, align: 'right' },
        { title: 'Média', width: 28, align: 'right' },
      ],
      report.anomalies.map((a) => [
        formatDate(a.date),
        a.description,
        a.categoryName,
        formatCurrency(a.amount),
        formatCurrency(a.categoryAverage),
      ]),
    )
  else doc.paragraph('Nenhum gasto fora do padrão neste mês.')

  const spent = report.categories.filter((c) => c.current > 0)
  if (spent.length) {
    doc.section('Para onde foi o dinheiro', 14)
    doc.table(
      [
        { title: 'Categoria', width: 98 },
        { title: 'Total', width: 40, align: 'right' },
        { title: 'Parte das despesas', width: 40, align: 'right' },
      ],
      spent.map((c) => [
        c.name,
        formatCurrency(c.current),
        `${Math.round((c.current / report.comparison.currentExpense) * 100)}%`,
      ]),
    )
  }

  doc.section('Evolução dos últimos 12 meses', 70)
  drawEvolution(doc, report)
  doc.table(
    [
      { title: 'Mês', width: 58 },
      { title: 'Receitas', width: 40, align: 'right' },
      { title: 'Despesas', width: 40, align: 'right' },
      { title: 'Resultado', width: 40, align: 'right' },
    ],
    report.evolution.map((m) => [
      formatMonth(m.month),
      formatCurrency(m.income),
      formatCurrency(m.expense),
      formatCurrency(m.result),
    ]),
  )

  doc.footers()
  return doc.pdf.output('blob')
}
