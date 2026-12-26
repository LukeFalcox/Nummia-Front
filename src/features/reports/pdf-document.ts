import { jsPDF } from 'jspdf'

/** Base dos relatórios em PDF. Só é baixada junto com eles, quando a pessoa pede o arquivo. */

export const INK = '#0f172a'
export const MUTED = '#5b6776'
export const LINE = '#dde4e6'
export const SOFT = '#f3f7f6'
export const BRAND = '#047857'
export const MARGIN = 16
export const WIDTH = 210 - MARGIN * 2
export const BOTTOM = 297 - 18

/** As fontes padrão do PDF só têm caracteres latinos: tira emojis e afins. */
function clean(text: string) {
  return text
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[^\x20-\xff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export type Column = { title: string; width: number; align?: 'right' }

export class ReportDocument {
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

  /** Faixa da marca, nome da pessoa e título, no alto da primeira página. */
  header(title: string, name?: string) {
    this.pdf.setProperties({ title, creator: 'Nummia' })
    this.pdf.setLanguage('pt-BR')
    this.pdf.setFillColor(BRAND).rect(0, 0, 210, 3, 'F')
    this.y = 16
    this.text('Nummia', MARGIN, this.y, {
      size: 11,
      bold: true,
      color: BRAND,
    })
    if (name)
      this.text(name, MARGIN + WIDTH, this.y, {
        color: MUTED,
        align: 'right',
        maxWidth: 110,
      })
    this.y += 9
    this.text(title, MARGIN, this.y, { size: 18, bold: true })
  }

  /** Quadros com um valor em destaque, dois por linha. */
  tiles(items: Array<{ label: string; value: string; hint?: string }>) {
    const gap = 4
    const width = (WIDTH - gap) / 2
    items.forEach((item, i) => {
      const x = MARGIN + (i % 2) * (width + gap)
      const y = this.y + Math.floor(i / 2) * (22 + gap)
      this.pdf.setFillColor(SOFT).roundedRect(x, y, width, 22, 2, 2, 'F')
      this.text(item.label, x + 4, y + 6, { size: 8.5, color: MUTED })
      this.text(item.value, x + 4, y + 13, { size: 14, bold: true })
      if (item.hint)
        this.text(item.hint, x + 4, y + 18.5, {
          size: 8,
          color: MUTED,
          maxWidth: width - 8,
        })
    })
    this.y += Math.ceil(items.length / 2) * (22 + gap) - gap
  }

  section(title: string, contentHeight: number, note?: string) {
    this.ensure(14 + contentHeight)
    this.y += 9
    this.text(title, MARGIN, this.y, {
      size: 12.5,
      bold: true,
      maxWidth: WIDTH,
    })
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

  /** Texto corrido, quebrado na largura da página. */
  note(value: string, { size = 8.5, color = MUTED } = {}) {
    this.pdf.setFont('helvetica', 'normal').setFontSize(size)
    const lines = this.pdf.splitTextToSize(
      // O valor não se separa do R$ na quebra da linha.
      clean(value).replace(/R\$ /g, 'R$\u00a0'),
      WIDTH,
    ) as Array<string>
    for (const line of lines) {
      this.ensure(5)
      this.text(line, MARGIN, this.y + 1, { size, color })
      this.y += size * 0.5
    }
    this.y += 1.5
  }

  /** Fatia de rosca; os ângulos são frações da volta, a partir do topo. */
  ring(
    [cx, cy]: [number, number],
    [inner, outer]: [number, number],
    [from, to]: [number, number],
    color: string,
  ) {
    if (to <= from) return
    const steps = Math.max(2, Math.ceil((to - from) * 120))
    const arc = (radius: number) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const angle = (from + ((to - from) * i) / steps) * 2 * Math.PI
        return [cx + radius * Math.sin(angle), cy - radius * Math.cos(angle)]
      })
    const points = [...arc(outer), ...arc(inner).reverse()]
    this.pdf.setFillColor(color).lines(
      points.slice(1).map(([x, y], i) => [x - points[i][0], y - points[i][1]]),
      points[0][0],
      points[0][1],
      [1, 1],
      'F',
      true,
    )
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
      let { size = 9.5 } = style
      // Valor cortado engana: em vez de reticências, a letra diminui.
      if (right) {
        this.pdf.setFont('helvetica', 'normal').setFontSize(size)
        const needed = this.pdf.getTextWidth(clean(cells[i]))
        size *= Math.min(1, (column.width - 4) / needed || 1)
      }
      this.text(cells[i], right ? x + column.width - 2 : x + 2, this.y + 3.6, {
        ...style,
        size,
        align: right ? 'right' : 'left',
        maxWidth: right ? undefined : column.width - 4,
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
