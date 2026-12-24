/**
 * Lê extratos em OFX ou CSV no próprio navegador, sem enviar nada ao servidor.
 *
 * Segue as mesmas regras do `StatementParser.java` do back-end, que é quem lê o arquivo
 * na importação: ao mudar uma regra lá, mude aqui também.
 */

export const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_ROWS = 1000

export interface StatementRow {
  /** "yyyy-MM-dd" */
  date: string
  description: string
  /** Em centavos: positivo = entrada, negativo = saída. */
  cents: number
}

export interface Statement {
  /** Fatura de cartão ou extrato de conta. */
  kind: 'card' | 'bank'
  rows: Array<StatementRow>
}

/** Problema no arquivo, com texto pronto para mostrar a quem enviou. */
export class StatementError extends Error {}

export async function readStatementFile(file: File): Promise<Statement> {
  if (file.size > MAX_FILE_BYTES)
    throw new StatementError(
      'O arquivo passa de 2 MB. Exporte um período menor.',
    )
  return parseStatement(new Uint8Array(await file.arrayBuffer()))
}

export function parseStatement(content: Uint8Array): Statement {
  const text = decode(content)
  if (text.startsWith('%PDF'))
    throw new StatementError(
      'Este arquivo é um PDF. No app ou site do banco, escolha exportar o extrato em OFX ou CSV.',
    )
  if (text.startsWith('PK'))
    throw new StatementError(
      'Este arquivo é uma planilha do Excel. Exporte o extrato em OFX ou CSV.',
    )
  if (!text.trim()) throw new StatementError('O arquivo está vazio.')
  const head = text.slice(0, 2000).toUpperCase()
  const statement =
    head.includes('<OFX') || head.includes('OFXHEADER')
      ? parseOfx(text)
      : parseCsv(text)
  if (statement.rows.length === 0)
    throw new StatementError(
      'Não encontramos lançamentos neste arquivo. Envie o extrato em OFX ou CSV.',
    )
  if (statement.rows.length > MAX_ROWS)
    throw new StatementError(
      `O arquivo tem mais de ${MAX_ROWS} lançamentos. Exporte um período menor.`,
    )
  return statement
}

/** UTF-8 quando válido; senão Windows-1252 (comum em OFX e CSV de bancos brasileiros). */
function decode(content: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content)
  } catch {
    return new TextDecoder('windows-1252').decode(content)
  }
}

/** Minúsculas, sem acentos e sem espaços extras. */
export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------- OFX ----------

function parseOfx(text: string): Statement {
  const rows: Array<StatementRow> = []
  const blocks = text.matchAll(
    /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi,
  )
  for (const [, block] of blocks) {
    const [, y, m, d] =
      /^(\d{4})(\d{2})(\d{2})/.exec(ofxTag(block, 'DTPOSTED')) ?? []
    const date = isoDate(Number(y), Number(m), Number(d))
    const cents = parseCents(ofxTag(block, 'TRNAMT'))
    if (!date || !cents) continue
    rows.push({
      date,
      cents,
      description: cleanDescription(
        ofxTag(block, 'MEMO') || ofxTag(block, 'NAME'),
      ),
    })
  }
  return { kind: /<CCSTMTRS>/i.test(text) ? 'card' : 'bank', rows }
}

function ofxTag(block: string, tag: string): string {
  return (
    new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block)?.[1].trim() ?? ''
  ).replace(/&amp;/g, '&')
}

// ---------- CSV ----------

interface Columns {
  date: number
  description: number
  description2: number
  amount: number
  credit: number
  debit: number
  nubankCard: boolean
}

function parseCsv(text: string): Statement {
  const lines = text.split(/\r?\n/)
  const separator = detectSeparator(lines)
  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const columns = detectColumns(splitCsv(lines[i], separator))
    if (columns)
      return {
        kind: columns.nubankCard ? 'card' : 'bank',
        rows: parseCsvRows(lines.slice(i + 1), separator, columns),
      }
  }
  throw new StatementError(
    'Não reconhecemos as colunas do arquivo. Ele precisa ser o extrato em OFX ou CSV, com data, descrição e valor.',
  )
}

function parseCsvRows(
  lines: Array<string>,
  separator: string,
  columns: Columns,
): Array<StatementRow> {
  const rows: Array<StatementRow> = []
  for (const line of lines) {
    const cells = splitCsv(line, separator)
    const cell = (index: number) => cells[index] ?? ''
    // Linhas de saldo, totais e rodapés não têm data ou valor e ficam de fora.
    const date = parseDate(cell(columns.date))
    let cents: number | null
    if (columns.amount >= 0) {
      cents = parseCents(cell(columns.amount))
    } else {
      const credit = cell(columns.credit) ? parseCents(cell(columns.credit)) : 0
      const debit = cell(columns.debit) ? parseCents(cell(columns.debit)) : 0
      cents =
        credit === null || debit === null
          ? null
          : Math.abs(credit) - Math.abs(debit)
    }
    const description = cleanDescription(
      [cell(columns.description), cell(columns.description2)]
        .filter(Boolean)
        .join(' - '),
    )
    if (!date || !cents || !description) continue
    rows.push({
      date,
      description,
      cents: columns.nubankCard ? -cents : cents,
    })
  }
  return rows
}

const DESCRIPTION_NAMES = [
  'title',
  'titulo',
  'memo',
  'lancamento',
  'estabelecimento',
  'description',
  'detalhes',
]

function detectColumns(header: Array<string>): Columns | null {
  const names = header.map(normalize)
  const c: Columns = {
    date: -1,
    description: -1,
    description2: -1,
    amount: -1,
    credit: -1,
    debit: -1,
    // Fatura do cartão Nubank: compras vêm com valor positivo.
    nubankCard: names.join() === 'date,title,amount',
  }
  names.forEach((n, i) => {
    if (
      c.date < 0 &&
      (['data', 'date', 'dt'].includes(n) ||
        /^data[ _]/.test(n) ||
        /data (lancamento|movimento)/.test(n))
    ) {
      c.date = i
    } else if (
      c.description2 < 0 &&
      (/^(descri|histor)/.test(n) || DESCRIPTION_NAMES.includes(n))
    ) {
      // Alguns bancos têm "Histórico" e "Descrição": as duas vão para a descrição.
      if (c.description < 0) c.description = i
      else c.description2 = i
    } else if (
      c.amount < 0 &&
      (n.startsWith('valor') || ['amount', 'value', 'quantia'].includes(n))
    ) {
      c.amount = i
    } else if (c.credit < 0 && /^(credito|entrada|credit$)/.test(n)) {
      c.credit = i
    } else if (c.debit < 0 && /^(debito|saida|debit$)/.test(n)) {
      c.debit = i
    }
  })
  const hasAmount = c.amount >= 0 || (c.credit >= 0 && c.debit >= 0)
  return c.date >= 0 && c.description >= 0 && hasAmount ? c : null
}

function detectSeparator(lines: Array<string>): string {
  const sample = lines.slice(0, 10).join('')
  const count = (char: string) => sample.split(char).length - 1
  const [semicolons, commas, tabs] = [count(';'), count(','), count('\t')]
  if (tabs > semicolons && tabs > commas) return '\t'
  return semicolons >= commas ? ';' : ','
}

function splitCsv(line: string, separator: string): Array<string> {
  const cells: Array<string> = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"'
        i++
      } else quoted = !quoted
    } else if (char === separator && !quoted) {
      cells.push(current.trim())
      current = ''
    } else current += char
  }
  cells.push(current.trim())
  return cells
}

// ---------- valores e datas ----------

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null
}

function parseDate(value: string): string | null {
  // A hora, quando vem junto ("dd/MM/aaaa hh:mm"), é ignorada.
  const v = value.trim().split(/[ T]/)[0]
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(v)
  if (!m) return null
  const year = Number(m[3])
  return isoDate(year < 100 ? 2000 + year : year, Number(m[2]), Number(m[1]))
}

/** Aceita "1.234,56", "-1234.56", "R$ 12,30", "(12,30)", "12,30 D" e "12,30-". */
function parseCents(value: string): number | null {
  let v = value.replace(/R\$|\s/g, '').toUpperCase()
  let negative = false
  if (/^\(.*\)$/.test(v)) {
    negative = true
    v = v.slice(1, -1)
  }
  if (/[DC]$/.test(v)) {
    negative ||= v.endsWith('D')
    v = v.slice(0, -1)
  }
  if (v.endsWith('-')) {
    negative = true
    v = v.slice(0, -1)
  }
  if (v.startsWith('+')) v = v.slice(1)
  if (v.startsWith('-')) {
    negative = !negative
    v = v.slice(1)
  }
  if (!/^[0-9.,]*\d[0-9.,]*$/.test(v)) return null
  const comma = v.lastIndexOf(',')
  const dot = v.lastIndexOf('.')
  if (comma > dot) {
    v = v.replace(/\./g, '').replace(',', '.') // 1.234,56
  } else if (comma >= 0) {
    v = v.replace(/,/g, '') // 1,234.56
  } else if (
    v.indexOf('.') !== dot || // 1.234.567
    (v.length - dot - 1 === 3 && dot >= 0 && !v.startsWith('0')) // 1.234
  ) {
    v = v.replace(/\./g, '')
  }
  const amount = Number(v)
  if (!Number.isFinite(amount)) return null
  const cents = Math.round(amount * 100)
  return negative ? -cents : cents
}

function cleanDescription(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 160)
}
