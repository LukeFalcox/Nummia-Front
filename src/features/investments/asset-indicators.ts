import type { AssetDetails, FundAssetKind, FundData } from '#/api/types'
import type { Stat } from '#/components/stat-panel'
import {
  formatCurrency,
  formatDate,
  formatMonth,
  formatPercent,
} from '#/lib/utils'

/**
 * Os indicadores do ativo com uma frase do que cada um quer dizer. As frases descrevem a conta e
 * nunca dizem se está caro ou barato: indicar compra ou venda é atividade regulada pela CVM.
 */

const NONE = '—'

export const formatRatio = (value: number) =>
  value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const fullDate = (iso: string) =>
  formatDate(iso, { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Por que o P/VP ou o P/L ficou sem valor. */
function missingRatio(d: AssetDetails, unit: string) {
  if (d.eventAfterReport)
    return `Volta no próximo informe: ${unit === 'cota' ? 'as cotas mudaram' : 'as ações mudaram'} de quantidade`
  if (d.price === undefined && !d.quote)
    return `Precisa da quantidade: importe da B3 ou conecte`
  return 'Os dados publicados não permitem calcular'
}

function priceToBook(d: AssetDetails, unit: string): Stat {
  if (d.priceToBook === undefined)
    return { label: 'P/VP', value: NONE, hint: missingRatio(d, unit) }
  const diff = Math.round((d.priceToBook - 1) * 100)
  return {
    label: 'P/VP',
    value: formatRatio(d.priceToBook),
    hint:
      diff === 0
        ? 'Preço igual ao valor patrimonial'
        : `Preço ${Math.abs(diff)}% ${diff > 0 ? 'acima' : 'abaixo'} do valor patrimonial`,
  }
}

function dividendYield(d: AssetDetails): Stat {
  const label = 'Dividend yield (12 meses)'
  if (!d.dividendYield)
    return {
      label,
      value: NONE,
      hint: d.fund
        ? 'O que o fundo informou não fecha'
        : 'Importe a Movimentação da B3 com 12 meses',
    }
  return {
    label,
    value: formatPercent(d.dividendYield.percent, 2),
    hint:
      d.dividendYield.source === 'MOVEMENTS'
        ? 'O que pagou por unidade sobre o preço de hoje'
        : d.dividendYield.source === 'COMPANY'
          ? 'Dividendos e JCP que a empresa pagou, sobre o preço'
          : 'Soma dos meses, informada pelo fundo',
  }
}

/** O preço usado nas contas: o da bolsa ou, sem ele, o da carteira. */
function marketPrice(d: AssetDetails): Stat {
  const label = 'Cotação'
  if (d.quote)
    return {
      label,
      value: formatCurrency(d.quote.price),
      hint: `Em ${new Date(d.quote.at).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })}, com atraso de até 45 min`,
    }
  return {
    label,
    value: d.price === undefined ? NONE : formatCurrency(d.price),
    hint:
      d.price === undefined
        ? 'Sem cotação no momento'
        : 'Preço da sua carteira na última atualização',
  }
}

function lastIncome(d: AssetDetails): Stat {
  const label = 'Último rendimento'
  const paid = d.payments.find((p) => p.perUnit !== undefined)
  if (paid?.perUnit !== undefined)
    return {
      label,
      value: formatCurrency(paid.perUnit),
      hint: `Por cota, pago em ${fullDate(paid.date)}`,
    }
  const informed = d.fund?.lastIncome
  if (informed)
    return {
      label,
      value: formatCurrency(informed.value),
      hint: `Por cota, no informe de ${formatMonth(informed.month)}`,
    }
  return {
    label,
    value: NONE,
    hint: 'Importe a Movimentação da B3 para ver',
  }
}

/** Tijolo, papel ou fundo de fundos, pelo que passa de dois terços do que o fundo investe. */
export function fundKind(fund: FundData) {
  const share = (kind: FundAssetKind) =>
    fund.composition.find((c) => c.kind === kind)?.percent ?? 0
  const invested = 100 - share('CASH')
  if (fund.composition.length === 0 || invested < 10) return undefined
  const main = (kind: FundAssetKind) => share(kind) / invested >= 2 / 3
  if (main('PROPERTIES')) return 'Fundo de tijolo'
  if (main('CREDIT')) return 'Fundo de papel'
  if (main('FUNDS')) return 'Fundo de fundos'
  return 'Híbrido'
}

const INVESTORS: Record<string, string> = {
  'INVESTIDORES EM GERAL': 'Geral',
  'INVESTIDOR QUALIFICADO': 'Investidor qualificado',
  'INVESTIDOR PROFISSIONAL': 'Investidor profissional',
  'INVESTIDOR QUALIFICADO E PROFISSIONAL': 'Qualificado e profissional',
}

export const fundInvestors = (fund: FundData) =>
  fund.investors && (INVESTORS[fund.investors] ?? fund.investors)

export function fundVacancy({ properties }: FundData) {
  if (!properties) return 'Sem imóveis próprios para alugar'
  return properties.vacancy === undefined
    ? undefined
    : formatPercent(properties.vacancy, 1)
}

export function indicators(d: AssetDetails): Array<Stat> {
  const { fund, company } = d
  if (fund)
    return [
      marketPrice(d),
      priceToBook(d, 'cota'),
      dividendYield(d),
      lastIncome(d),
    ]
  if (!company) return d.quote ? [marketPrice(d)] : []
  const loss =
    company.earningsPerShare !== undefined && company.earningsPerShare <= 0
  return [
    marketPrice(d),
    {
      label: 'P/L',
      value:
        d.priceToEarnings === undefined ? NONE : formatRatio(d.priceToEarnings),
      hint:
        d.priceToEarnings !== undefined
          ? 'Preço dividido pelo lucro de 12 meses por ação'
          : loss
            ? 'A empresa teve prejuízo em 12 meses'
            : missingRatio(d, 'ação'),
    },
    priceToBook(d, 'ação'),
    dividendYield(d),
  ]
}
