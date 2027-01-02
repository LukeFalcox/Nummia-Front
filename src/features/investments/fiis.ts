import type { Investment, InvestmentType } from '#/api/types'
import {
  investmentTypeColor,
  investmentTypeLabel,
} from '#/features/investments/investment-labels'
import { FII_TYPES } from '#/features/investments/fii-types'

/** Divisão da carteira com os fundos imobiliários abertos por tipo. */

export type FiiType = keyof typeof FII_TYPES | 'unknown'

/** Os mesmos nomes que o assistente usa. */
export const FII_TYPE_LABELS: Record<FiiType, { one: string; many: string }> = {
  brick: { one: 'FII de tijolo', many: 'Tijolo (imóveis)' },
  paper: { one: 'FII de papel', many: 'Papel (CRIs e outros títulos)' },
  funds: { one: 'Fundo de fundos', many: 'Fundos de fundos' },
  hybrid: { one: 'FII híbrido', many: 'Híbridos' },
  unknown: { one: 'FII', many: 'Não classificados' },
}

const typeByTicker = new Map<string, FiiType>(
  (Object.keys(FII_TYPES) as Array<keyof typeof FII_TYPES>).flatMap((type) =>
    FII_TYPES[type].map((ticker) => [ticker, type] as const),
  ),
)

const TYPE_FROM_API: Record<NonNullable<Investment['fundType']>, FiiType> = {
  BRICK: 'brick',
  PAPER: 'paper',
  FUNDS: 'funds',
  HYBRID: 'hybrid',
}

/** Units (pacotes de ações) também terminam em 11, como as cotas de FII. */
const UNITS = 'ALUP BPAC ENGI IGTI KLBN PPLA RNEW SANB SAPR TAEE'.split(' ')

/** "XPLG" de XPLG11, e também dos recibos e direitos (XPLG12 a XPLG15). */
function fundTicker(i: Investment) {
  const text = (i.code?.trim() || i.name.trim()).toUpperCase()
  return /^([A-Z]{4})1[1-5]\b/.exec(text)?.[1]
}

/** O tipo do fundo imobiliário, ou ausente se o investimento não é um. */
export function fiiType(i: Investment): FiiType | undefined {
  if (i.subtype && i.subtype !== 'REAL_ESTATE_FUND') return undefined
  // A planilha da B3 traz os FIIs na aba "Fundo de Investimento".
  if (i.type !== 'EQUITY' && i.type !== 'MUTUAL_FUND') return undefined
  const ticker = fundTicker(i)
  const known = ticker && typeByTicker.get(ticker)
  if (known) return known
  const name = i.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const isFii =
    i.subtype === 'REAL_ESTATE_FUND' ||
    /\bfiis?\b|\bimob/.test(name) ||
    (i.type === 'EQUITY' && !!ticker && !UNITS.includes(ticker))
  if (!isFii) return undefined
  // Fundos que trocaram de código ou são novos não estão na lista: vale o informe que a API leu.
  return i.fundType ? TYPE_FROM_API[i.fundType] : 'unknown'
}

/** Classe como a pessoa vê: os FIIs ficam fora das ações e dos fundos. */
export type InvestmentKind = InvestmentType | 'FII'

export const investmentKind = (i: Investment): InvestmentKind =>
  fiiType(i) ? 'FII' : i.type

export const kindColor = (kind: InvestmentKind) =>
  kind === 'FII' ? 'var(--chart-2)' : investmentTypeColor(kind)

export interface AllocationSlice {
  kind: InvestmentKind
  label: string
  balance: number
  /** Só nos fundos imobiliários, do maior para o menor. */
  parts: Array<{ type: FiiType; label: string; balance: number }>
}

export function allocation(investments: Array<Investment>) {
  const slices = new Map<AllocationSlice['kind'], AllocationSlice>()
  for (const i of investments) {
    const type = fiiType(i)
    const kind = type ? 'FII' : i.type
    const slice = slices.get(kind) ?? {
      kind,
      label:
        kind === 'FII'
          ? 'Fundos imobiliários'
          : kind === 'EQUITY'
            ? 'Ações'
            : investmentTypeLabel(kind),
      balance: 0,
      parts: [],
    }
    slices.set(kind, slice)
    slice.balance += i.balance
    if (!type) continue
    const part = slice.parts.find((p) => p.type === type)
    if (part) part.balance += i.balance
    else
      slice.parts.push({
        type,
        label: FII_TYPE_LABELS[type].many,
        balance: i.balance,
      })
  }
  const bySize = (a: { balance: number }, b: { balance: number }) =>
    b.balance - a.balance
  for (const slice of slices.values()) slice.parts.sort(bySize)
  return [...slices.values()].filter((s) => s.balance > 0).sort(bySize)
}
