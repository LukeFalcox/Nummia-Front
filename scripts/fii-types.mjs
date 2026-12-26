/**
 * Tipo de cada fundo imobiliário (papel, tijolo, fundo de fundos ou híbrido), pelos informes
 * que os fundos entregam à CVM (dados.cvm.gov.br, grátis). Gera src/features/investments/fii-types.ts.
 *
 *   node scripts/fii-types.mjs [ano]
 *
 * Vale rodar a cada trimestre: os fundos mudam devagar.
 */
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const BASE = 'https://dados.cvm.gov.br/dados/FII/DOC'

/** Quanto da carteira do fundo precisa estar em um só tipo para ele levar esse nome. */
const MAJORITY = 2 / 3
/** A partir daqui o fundo controla o outro: conta o que há dentro dele, não a cota. */
const CONTROL = 0.5

export function parseCsv(text) {
  const [header, ...lines] = text.split(/\r?\n/).filter(Boolean)
  const names = header.split(';')
  return lines.map((line) => {
    const cells = line.split(';')
    return Object.fromEntries(names.map((name, i) => [name, cells[i]]))
  })
}

const digits = (cnpj) => (cnpj ?? '').replace(/\D/g, '').padStart(14, '0')
const sum = (row, fields) =>
  fields.reduce((total, field) => total + (Number(row?.[field]) || 0), 0)

const BRICK = [
  'Direitos_Bens_Imoveis',
  'Acoes_Sociedades_Atividades_FII',
  'Cotas_Sociedades_Atividades_FII',
  'CEPAC',
]
const PAPER = [
  'CRI',
  'CRI_CRA',
  'Letras_Hipotecarias',
  'LCI',
  'LCI_LCA',
  'LIG',
  'Debentures',
]

/** Última versão do informe de cada fundo em cada mês: { cnpj: { mês: linha } } */
function byFund(rows) {
  const funds = new Map()
  for (const row of rows) {
    const cnpj = digits(row.CNPJ_Fundo_Classe)
    const months = funds.get(cnpj) ?? {}
    funds.set(cnpj, months)
    const month = row.Data_Referencia.slice(0, 7)
    if (!months[month] || Number(row.Versao) >= Number(months[month].Versao))
      months[month] = row
  }
  return funds
}

/**
 * `general`, `assets` e `extra` são as tabelas geral, ativo_passivo e complemento do informe
 * mensal; `holdings` é a tabela ativo do trimestral; `history`, a geral de anos anteriores.
 */
export function classifyFunds({ general, assets, extra, holdings, history }) {
  const quarter = holdings
    .map((h) => h.Data_Referencia.slice(0, 7))
    .reduce((a, b) => (a > b ? a : b))
  const funds = byFund(general)
  const balance = byFund(assets)
  const equity = byFund(extra)
  // Os dados do fim do trimestre, para casar com a lista de cotas; senão, os mais novos.
  const pick = (months) =>
    months && (months[quarter] ?? months[Object.keys(months).sort().pop()])

  const held = new Map()
  const lastVersion = new Map()
  for (const h of holdings) {
    if (h.Data_Referencia.slice(0, 7) !== quarter) continue
    const cnpj = digits(h.CNPJ_Fundo_Classe)
    lastVersion.set(
      cnpj,
      Math.max(lastVersion.get(cnpj) ?? 0, Number(h.Versao)),
    )
  }
  for (const h of holdings) {
    const cnpj = digits(h.CNPJ_Fundo_Classe)
    if (h.Tipo !== 'FII' || h.Data_Referencia.slice(0, 7) !== quarter) continue
    if (Number(h.Versao) !== lastVersion.get(cnpj)) continue
    held.set(cnpj, [
      ...(held.get(cnpj) ?? []),
      { cnpj: digits(h.CNPJ_Emissor), value: Number(h.Valor) || 0 },
    ])
  }

  /** Parte de cada tipo na carteira do fundo, abrindo os fundos que ele controla. */
  function mix(cnpj, path = []) {
    const row = pick(balance.get(cnpj))
    const total = sum(row, ['Total_Investido'])
    if (!(total > 0)) return undefined
    const result = {
      brick: sum(row, BRICK) / total,
      paper: sum(row, PAPER) / total,
      funds: sum(row, ['FII']) / total,
    }
    if (path.length >= 4) return result
    for (const h of held.get(cnpj) ?? []) {
      const worth = sum(pick(equity.get(h.cnpj)), ['Patrimonio_Liquido'])
      if (h.cnpj === cnpj || path.includes(h.cnpj)) continue
      if (!(worth > 0) || h.value / worth < CONTROL) continue
      const inner = mix(h.cnpj, [...path, cnpj])
      if (!inner) continue
      const weight = Math.min(h.value / total, result.funds)
      result.funds -= weight * (1 - inner.funds)
      result.brick += weight * inner.brick
      result.paper += weight * inner.paper
    }
    return result
  }

  function typeOf(cnpj) {
    const m = mix(cnpj)
    if (!m) return undefined
    const known = m.brick + m.paper + m.funds
    // O resto está em outra coisa (participações, caixa): não dá para dizer o tipo.
    if (known < 0.5) return undefined
    if (m.brick / known >= MAJORITY) return 'brick'
    if (m.paper / known >= MAJORITY) return 'paper'
    if (m.funds / known >= MAJORITY) return 'funds'
    return 'hybrid'
  }

  // O código na bolsa vem do ISIN: BRXPLGCTF002 é XPLG11.
  const tickerOf = (row) => /^BR([A-Z]{4})CTF/.exec(row.Codigo_ISIN ?? '')?.[1]
  // Fundos copiam o código de outro por engano: vale quem usou primeiro.
  const firstUse = new Map()
  for (const row of [...history, ...general]) {
    const ticker = tickerOf(row)
    if (!ticker) continue
    const uses = firstUse.get(ticker) ?? {}
    firstUse.set(ticker, uses)
    const cnpj = digits(row.CNPJ_Fundo_Classe)
    if (!uses[cnpj] || row.Data_Referencia < uses[cnpj])
      uses[cnpj] = row.Data_Referencia
  }
  const types = {}
  for (const [ticker, uses] of firstUse) {
    const first = Object.values(uses).sort()[0]
    const owners = Object.keys(uses).filter((cnpj) => uses[cnpj] === first)
    const months = funds.get(owners[0])
    // Dois ao mesmo tempo, ou um fundo que já acabou: sem tipo é melhor que errado.
    if (owners.length > 1 || !months) continue
    const row = months[Object.keys(months).sort().pop()]
    if (row.Mercado_Negociacao_Bolsa !== 'S') continue
    const type = typeOf(owners[0])
    if (type) types[ticker] = type
  }
  return { date: quarter, types }
}

/** Arquivos de um .zip: { nome: texto } */
export function unzip(buffer) {
  let end = buffer.length - 22
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('O arquivo baixado não é um .zip.')
  const files = {}
  let p = buffer.readUInt32LE(end + 16)
  for (let n = buffer.readUInt16LE(end + 10); n > 0; n--) {
    const nameLength = buffer.readUInt16LE(p + 28)
    const name = buffer.toString('latin1', p + 46, p + 46 + nameLength)
    const local = buffer.readUInt32LE(p + 42)
    const start =
      local +
      30 +
      buffer.readUInt16LE(local + 26) +
      buffer.readUInt16LE(local + 28)
    const data = buffer.subarray(start, start + buffer.readUInt32LE(p + 20))
    files[name] = (
      buffer.readUInt16LE(p + 10) === 8 ? inflateRawSync(data) : data
    ).toString('latin1')
    p +=
      46 +
      nameLength +
      buffer.readUInt16LE(p + 30) +
      buffer.readUInt16LE(p + 32)
  }
  return files
}

async function download(kind, year) {
  const url = `${BASE}/${kind.toUpperCase()}/DADOS/${kind}_fii_${year}.zip`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const files = unzip(Buffer.from(await response.arrayBuffer()))
  return (table) => parseCsv(files[`${kind}_fii_${table}_${year}.csv`])
}

async function main() {
  const year = Number(process.argv[2]) || new Date().getFullYear()
  const [monthly, quarterly, ...past] = await Promise.all([
    download('inf_mensal', year),
    download('inf_trimestral', year),
    download('inf_mensal', year - 1),
    download('inf_mensal', year - 2),
  ])
  const result = classifyFunds({
    general: monthly('geral'),
    assets: monthly('ativo_passivo'),
    extra: monthly('complemento'),
    holdings: quarterly('ativo'),
    history: past.flatMap((file) => file('geral')),
  })
  await writeFile(
    new URL('../src/features/investments/fii-types.ts', import.meta.url),
    formatTypes(result),
  )
  console.log(`${Object.keys(result.types).length} fundos, ${result.date}`)
}

/** O arquivo do front, com os códigos em ordem: a revisão mostra só o que mudou. */
export function formatTypes({ date, types }) {
  const groups = ['brick', 'paper', 'funds', 'hybrid'].map((type) => {
    const tickers = Object.keys(types).filter((t) => types[t] === type)
    return `  ${type}: [\n${tickers
      .sort()
      .map((ticker) => `    '${ticker}',\n`)
      .join('')}  ],\n`
  })
  return `// Gerado por scripts/fii-types.mjs com os dados abertos da CVM. Não edite à mão.

/** Mês dos informes usados. */
export const FII_TYPES_DATE = '${date}'

/** Código na bolsa (sem o 11) dos fundos de cada tipo. */
export const FII_TYPES = {
${groups.join('')}}
`
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
