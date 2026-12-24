import { jsPDF } from 'jspdf'
import type { CategoryComparison } from '#/api/types'
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatMonth,
} from '#/lib/utils'
import { changeLabel, reportTotals } from './report'
import type { MonthReport } from './report'

/** Este arquivo (com o jsPDF) só é baixado quando a pessoa pede o PDF. */

const INK = '#0f172a'
const MUTED = '#5b6776'
const LINE = '#dde4e6'
const SOFT = '#f3f7f6'
const BRAND = '#047857'
const INCOME = '#1f9d63'
const EXPENSE = '#d6453f'

const MARGIN = 16
const WIDTH = 210 - MARGIN * 2
const BOTTOM = 297 - 18

/** As fontes padrão do PDF só têm caracteres latinos: tira emojis e afins. */
function clean(text: string) {
  return text
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[^\x20-\xff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

type Column = { title: string; width: number; align?: 'right' }

class ReportDocument {
  readonly pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  y = MARGIN

  text(
    value: string,
    x: number,
    y: number,
    {
      size = 9.5,
      color = INK,
      bold = false,
      align = 'left',
      maxWidth,
    }: {
      size?: number
      color?: string
      bold?: boolean
      align?: 'left' | 'right' | 'center'
      maxWidth?: number
    } = {},
  ) {
    this.pdf
      .setFont('helvetica', bold ? 'bold' : 'normal')
      .setFontSize(size)
      .setTextColor(color)
    let line = clean(value)
    if (maxWidth && this.pdf.getTextWidth(line) > maxWidth) {
      while (line && this.pdf.getTextWidth(`${line}...`) > maxWidth)
        line = line.slice(0, -1)
      line = `${line.trimEnd()}...`
    }
    this.pdf.text(line, x, y, { align })
  }

  /** Passa para a próxima página quando não cabem mais `height` mm. */
  ensure(height: number) {
    if (this.y + height <= BOTTOM) return false
    this.pdf.addPage()
    this.y = MARGIN + 4
    return true
  }

  section(title: string, contentHeight: number, note?: string) {
    this.ensure(14 + contentHeight)
    this.y += 9
    this.text(title, MARGIN, this.y, { size: 12.5, bold: true })
    if (note) {
      this.y += 5
      this.text(note, MARGIN, this.y, { size: 8.5, color: MUTED })
    }
    this.y += 5
  }

  paragraph(value: string) {
    this.text(value, MARGIN, this.y + 1, { color: MUTED })
    this.y += 4
  }

  table(columns: Array<Column>, rows: Array<Array<string>>) {
    const header = () => {
      this.pdf.setFillColor(SOFT).rect(MARGIN, this.y - 1, WIDTH, 7, 'F')
      this.row(
        columns,
        columns.map((c) => c.title),
        { color: MUTED, size: 8.5 },
      )
    }
    header()
    for (const row of rows) {
      if (this.ensure(7)) header()
      this.row(columns, row)
      this.pdf
        .setDrawColor(LINE)
        .setLineWidth(0.2)
        .line(MARGIN, this.y - 1, MARGIN + WIDTH, this.y - 1)
    }
  }

  private row(
    columns: Array<Column>,
    cells: Array<string>,
    style: { color?: string; size?: number } = {},
  ) {
    let x = MARGIN
    columns.forEach((column, i) => {
      const right = column.align === 'right'
      this.text(cells[i], right ? x + column.width - 2 : x + 2, this.y + 3.6, {
        ...style,
        align: right ? 'right' : 'left',
        maxWidth: column.width - 4,
      })
      x += column.width
    })
    this.y += 7
  }

  footers() {
    const pages = this.pdf.getNumberOfPages()
    for (let page = 1; page <= pages; page++) {
      this.pdf.setPage(page)
      this.text(
        `Gerado em ${new Date().toLocaleDateString('pt-BR')} em nummia.app.br`,
        MARGIN,
        288,
        { size: 8, color: MUTED },
      )
      this.text(`${page} de ${pages}`, MARGIN + WIDTH, 288, {
        size: 8,
        color: MUTED,
        align: 'right',
      })
    }
  }
}

function drawTotals(doc: ReportDocument, report: MonthReport) {
  const gap = 4
  const width = (WIDTH - gap) / 2
  reportTotals(report).forEach((total, i) => {
    const x = MARGIN + (i % 2) * (width + gap)
    const y = doc.y + Math.floor(i / 2) * (22 + gap)
    doc.pdf.setFillColor(SOFT).roundedRect(x, y, width, 22, 2, 2, 'F')
    doc.text(total.label, x + 4, y + 6, { size: 8.5, color: MUTED })
    doc.text(total.value, x + 4, y + 13, { size: 14, bold: true })
    if (total.hint)
      doc.text(total.hint, x + 4, y + 18.5, {
        size: 8,
        color: MUTED,
        maxWidth: width - 8,
      })
  })
  doc.y += 2 * 22 + gap
}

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
  doc.pdf.setProperties({ title, creator: 'Nummia' })
  doc.pdf.setLanguage('pt-BR')

  doc.pdf.setFillColor(BRAND).rect(0, 0, 210, 3, 'F')
  doc.y = 16
  doc.text('Nummia', MARGIN, doc.y, { size: 11, bold: true, color: BRAND })
  if (name)
    doc.text(name, MARGIN + WIDTH, doc.y, {
      color: MUTED,
      align: 'right',
      maxWidth: 110,
    })
  doc.y += 9
  doc.text(title, MARGIN, doc.y, { size: 18, bold: true })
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
  drawTotals(doc, report)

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
