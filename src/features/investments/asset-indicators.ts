import type { AssetDetails } from '#/api/types'
import type { Stat } from '#/components/stat-panel'
import { formatCurrency, formatDate, formatPercent } from '#/lib/utils'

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
  if (d.price === undefined)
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
        : 'Soma dos meses, informada pelo fundo',
  }
}

export function indicators(d: AssetDetails): Array<Stat> {
  const { fund, company } = d
  if (fund)
    return [
      priceToBook(d, 'cota'),
      {
        label: 'Valor patrimonial da cota',
        value:
          fund.unitValue === undefined ? NONE : formatCurrency(fund.unitValue),
        hint:
          fund.unitValue === undefined
            ? 'O que o fundo informou não fecha'
            : 'Patrimônio dividido pelas cotas',
      },
      dividendYield(d),
      {
        label: 'Vacância',
        value:
          fund.properties?.vacancy === undefined
            ? NONE
            : formatPercent(fund.properties.vacancy, 1),
        hint: !fund.properties
          ? 'O fundo não tem imóveis próprios para alugar'
          : fund.properties.vacancy === undefined
            ? 'O que o fundo informou não fecha'
            : 'Parte da área dos imóveis que está vazia',
      },
    ]
  if (!company) return []
  const loss =
    company.earningsPerShare !== undefined && company.earningsPerShare <= 0
  return [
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
    {
      label: 'ROE',
      value:
        company.returnOnEquity === undefined
          ? NONE
          : formatPercent(company.returnOnEquity, 1),
      hint: 'Lucro de 12 meses sobre o patrimônio',
    },
    dividendYield(d),
  ]
}
