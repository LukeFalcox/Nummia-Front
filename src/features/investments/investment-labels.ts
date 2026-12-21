import type { InvestmentType } from '#/api/types'

export const INVESTMENT_TYPES: Array<{
  value: InvestmentType
  label: string
  color: string
}> = [
  { value: 'FIXED_INCOME', label: 'Renda fixa', color: 'var(--chart-1)' },
  { value: 'MUTUAL_FUND', label: 'Fundos', color: 'var(--chart-2)' },
  { value: 'EQUITY', label: 'Ações e FIIs', color: 'var(--chart-3)' },
  { value: 'ETF', label: 'ETFs', color: 'var(--chart-4)' },
  { value: 'SECURITY', label: 'Previdência', color: 'var(--chart-5)' },
  { value: 'COE', label: 'COE', color: 'var(--chart-6)' },
  { value: 'CRYPTO', label: 'Cripto', color: '#f59e0b' },
  { value: 'OTHER', label: 'Outros', color: '#94a3b8' },
]

const byValue = new Map(INVESTMENT_TYPES.map((t) => [t.value, t]))

export function investmentTypeLabel(type: InvestmentType) {
  return byValue.get(type)?.label ?? type
}

export function investmentTypeColor(type: InvestmentType) {
  return byValue.get(type)?.color ?? '#94a3b8'
}

const SUBTYPES: Record<string, string> = {
  CDB: 'CDB',
  LCI: 'LCI',
  LCA: 'LCA',
  LC: 'LC',
  CRI: 'CRI',
  CRA: 'CRA',
  LIG: 'LIG',
  LF: 'LF',
  TREASURY: 'Tesouro Direto',
  DEBENTURES: 'Debêntures',
  SAVINGS: 'Poupança',
  PGBL: 'PGBL',
  VGBL: 'VGBL',
  RETIREMENT: 'Previdência',
  STOCK: 'Ação',
  BDR: 'BDR',
  REAL_ESTATE_FUND: 'FII',
  DERIVATIVES: 'Derivativo',
  OPTION: 'Opção',
  INVESTMENT_FUND: 'Fundo',
  STOCK_FUND: 'Fundo de ações',
  MULTIMARKET_FUND: 'Multimercado',
  EXCHANGE_FUND: 'Fundo cambial',
  FIXED_INCOME_FUND: 'Fundo de renda fixa',
  FIP_FUND: 'FIP',
  OFFSHORE_FUND: 'Fundo no exterior',
  ETF_FUND: 'Fundo de ETF',
  STRUCTURED_NOTE: 'COE',
}

export function investmentSubtypeLabel(subtype?: string) {
  return subtype ? (SUBTYPES[subtype] ?? subtype) : undefined
}

/** "110% do CDI", "IPCA + 6% a.a." ou "12,5% a.a.". */
export function rateLabel(rate?: number, rateType?: string) {
  if (rate === undefined) return undefined
  const n = rate.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  if (!rateType) return `${n}% a.a.`
  if (rateType === 'IPCA' || rateType === 'IGPM')
    return `${rateType} + ${n}% a.a.`
  return `${n}% do ${rateType}`
}

const STATUS: Record<string, { label: string; tone: 'ok' | 'warn' | 'busy' }> =
  {
    UPDATED: { label: 'Atualizada', tone: 'ok' },
    UPDATING: { label: 'Atualizando', tone: 'busy' },
    LOGIN_ERROR: { label: 'Precisa reconectar', tone: 'warn' },
    OUTDATED: { label: 'Desatualizada', tone: 'warn' },
    WAITING_USER_INPUT: { label: 'Aguardando você', tone: 'warn' },
  }

export function connectionStatus(status: string) {
  return STATUS[status] ?? { label: status, tone: 'busy' as const }
}
