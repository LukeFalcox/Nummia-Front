import type { Investment } from '#/api/types'
import {
  FII_TYPE_LABELS,
  allocation,
  fiiType,
  investmentKind,
} from '#/features/investments/fiis'
import type { AllocationSlice } from '#/features/investments/fiis'
import { investmentSubtypeLabel } from '#/features/investments/investment-labels'

/** Cada classe da carteira aberta em subcategorias: tipo do FII, setor da ação, tipo do título... */

/** Recibos de empresas do exterior: JBSS32, AAPL34, IVVB39. */
const BDR = /^[A-Z0-9]{4}3[1-59]\b/

/** "Emp. Adm. Part. - Energia Elétrica" é a controladora de empresas do setor. */
export function sectorLabel(sector?: string) {
  const name = sector?.replace(/^emp[^-]*part[^-]*-\s*/i, '').trim()
  return /^sem setor/i.test(name ?? '') ? 'Holdings' : name || undefined
}

/** Títulos lançados à mão ou vindos do extrato só têm o tipo no nome. */
const TITLES = ['CDB', 'RDB', 'LCI', 'LCA', 'LC', 'LF', 'LIG', 'CRI', 'CRA']

function fixedIncome(i: Investment) {
  if (i.subtype) return investmentSubtypeLabel(i.subtype)
  if (/^tesouro\b/i.test(i.name)) return investmentSubtypeLabel('TREASURY')
  if (/^poupan[cç]a/i.test(i.name)) return investmentSubtypeLabel('SAVINGS')
  if (/^deb[eê]nture/i.test(i.name)) return investmentSubtypeLabel('DEBENTURES')
  const first = i.name.trim().split(/[\s-]/)[0].toUpperCase()
  return TITLES.find((t) => t === first)
}

function stock(i: Investment) {
  if (i.subtype === 'BDR' || BDR.test((i.code ?? i.name).trim().toUpperCase()))
    return 'BDRs (exterior)'
  if (i.subtype && i.subtype !== 'STOCK')
    return investmentSubtypeLabel(i.subtype)
  return sectorLabel(i.sector)
}

/** A subcategoria de um investimento, ou ausente se não dá para saber. */
export function subclass(i: Investment) {
  const fii = fiiType(i)
  if (fii) return fii === 'unknown' ? undefined : FII_TYPE_LABELS[fii].many
  if (i.type === 'FIXED_INCOME') return fixedIncome(i)
  if (i.type === 'EQUITY') return stock(i)
  return investmentSubtypeLabel(i.subtype)
}

const withoutSubclass = (kind: AllocationSlice['kind']) =>
  kind === 'FII'
    ? FII_TYPE_LABELS.unknown.many
    : kind === 'EQUITY'
      ? 'Sem setor informado'
      : 'Outros'

export interface Subclass {
  label: string
  balance: number
}

/** As classes, da maior para a menor, com as subcategorias na mesma ordem. */
export function detailedAllocation(investments: Array<Investment>) {
  return allocation(investments).map(({ kind, label, balance }) => {
    const parts = new Map<string, Subclass>()
    let known = false
    for (const i of investments) {
      if (investmentKind(i) !== kind || i.balance <= 0) continue
      const name = subclass(i)
      // "COE" dentro de COE ou "Previdência" dentro de Previdência não diz nada novo.
      if (name && name !== label) known = true
      const key = name ?? withoutSubclass(kind)
      const part = parts.get(key) ?? { label: key, balance: 0 }
      part.balance += i.balance
      parts.set(key, part)
    }
    return {
      kind,
      label,
      balance,
      parts: known
        ? [...parts.values()].sort((a, b) => b.balance - a.balance)
        : [],
    }
  })
}
