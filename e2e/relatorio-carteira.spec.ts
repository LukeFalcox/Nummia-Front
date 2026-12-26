import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Goal, Investment, InvestmentIncome } from '../src/api/types'
// @ts-expect-error script em JavaScript, sem tipos
import { classifyFunds } from '../scripts/fii-types.mjs'
import { allocation, fiiType } from '../src/features/investments/fiis'
import {
  buildPortfolioReport,
  grossAnnualRate,
} from '../src/features/investments/portfolio-report'

/** Relatório da carteira: as contas e o PDF. Todos os números são fictícios. */

const NOW = new Date(2026, 11, 26)

function investment(change: Partial<Investment>): Investment {
  return {
    id: change.name ?? 'x',
    source: 'MANUAL',
    name: 'CDB Banco X',
    type: 'FIXED_INCOME',
    balance: 10_000,
    updatedAt: '2026-12-26T12:00:00Z',
    ...change,
  }
}

const data = (
  investments: Array<Investment>,
  income?: Partial<InvestmentIncome>,
) => {
  const totalBalance = investments.reduce((sum, i) => sum + i.balance, 0)
  return {
    investments,
    summary: {
      totalBalance,
      totalInvested: 0,
      profit: 0,
      count: investments.length,
      byType: [],
    },
    income: income && {
      last12Months: 0,
      months: [],
      assets: [],
      from: '2025-12-01',
      to: '2026-12-10',
      ...income,
    },
  }
}

const goal = (change: Partial<Goal>): Goal => ({
  id: 'g',
  name: 'Independência',
  targetAmount: 100_000,
  currentAmount: 0,
  remainingAmount: 0,
  progressPercentage: 0,
  status: 'ACTIVE',
  linkedToInvestments: true,
  ...change,
})

test.describe('contas', () => {
  test('taxa de cada título, sem adivinhar a que falta', () => {
    const rate = (change: Partial<Investment>) =>
      grossAnnualRate(investment(change))
    expect(rate({ annualRate: 100, rateType: 'CDI' })).toBeCloseTo(13.65, 6)
    expect(rate({ annualRate: 12 })).toBe(12)
    expect(rate({ annualRate: 5, rateType: 'IPCA' })).toBeCloseTo(10.061, 6)
    expect(rate({ name: 'Tesouro Selic 2029', subtype: 'TREASURY' })).toBe(
      13.75,
    )
    // Sem taxa, índice desconhecido ou "CDI + 2%" digitado como 2% do CDI.
    expect(rate({ rateType: 'CDI' })).toBeUndefined()
    expect(rate({ annualRate: 5, rateType: 'IGPM' })).toBeUndefined()
    expect(rate({ annualRate: 2, rateType: 'CDI' })).toBeUndefined()
    expect(rate({ type: 'EQUITY', annualRate: 10 })).toBeUndefined()
  })

  test('imposto no vencimento: CDB paga, LCI de 2026 não', () => {
    const base = { annualRate: 10, dueDate: '2028-12-26', profit: 1000 }
    const { bank } = buildPortfolioReport(
      data([
        investment({ ...base, name: 'CDB Y', subtype: 'CDB' }),
        investment({ ...base, name: 'LCI Z', subtype: 'LCI' }),
      ]),
      [],
      {},
      NOW,
    )
    const [cdb, lci] = ['CDB Y', 'LCI Z'].map((name) =>
      bank.find((i) => i.investment.name === name)!,
    )
    // 10% ao ano por 2 anos rende 2.100; paga 15% disso e dos 1.000 que já rendeu.
    expect(cdb.atMaturity).toBeCloseTo(12_100 - 315 - 150, 4)
    expect(lci.atMaturity).toBeCloseTo(12_100, 4)
    // Em 12 meses o CDB paga 17,5%.
    expect(cdb.netRate).toBeCloseTo(8.25, 6)
    expect(lci.netRate).toBeCloseTo(10, 6)
  })

  test('meta: aporte para o prazo cumpre o patrimônio e a renda', () => {
    const portfolio = data(
      [investment({ name: 'FII', type: 'EQUITY', balance: 50_000 })],
      { monthlyAverage: 500, last12Months: 6000 },
    )
    const goals = [
      goal({ deadline: '2031-12-26', passiveIncomeTarget: 1500 }),
      goal({ id: 'other', linkedToInvestments: false }),
      goal({ id: 'cancelled', status: 'CANCELLED' }),
    ]
    const first = buildPortfolioReport(portfolio, goals, {}, NOW)
    expect(first.goals).toHaveLength(1)
    expect(first.projection?.rate).toBe(1)
    const [balance, income] = first.goals[0].targets
    expect(first.goals[0].monthsLeft).toBe(60)
    expect(income.neededBalance).toBe(150_000)
    for (const t of [balance, income]) {
      const again = buildPortfolioReport(
        portfolio,
        goals,
        { monthly: t.monthlyNeeded },
        NOW,
      ).goals[0].targets.find((x) => x.kind === t.kind)!
      expect(again.atDeadline).toBeCloseTo(t.target, 4)
    }
  })

  test('sem proventos nem taxa não há projeção inventada', () => {
    const report = buildPortfolioReport(
      data([investment({ rateType: 'CDI', subtype: 'CDB' })]),
      [goal({ passiveIncomeTarget: 1000 })],
      {},
      NOW,
    )
    expect(report.projection).toBeUndefined()
    expect(report.bank[0].atMaturity).toBeUndefined()
    const income = report.goals[0].targets[1]
    expect(income.current).toBeUndefined()
    expect(income.neededBalance).toBeUndefined()
  })

  test('juros de título com taxa conhecida não contam duas vezes', () => {
    const report = buildPortfolioReport(
      data([investment({ annualRate: 12 })], {
        monthlyAverage: 100,
        last12Months: 1200,
        assets: [
          {
            name: 'CDB Banco X',
            quantity: 0,
            incomplete: false,
            last12Months: 1200,
            total: 1200,
          },
        ],
      }),
      [],
      {},
      NOW,
    )
    expect(report.projection?.rate).toBeCloseTo((1.12 ** (1 / 12) - 1) * 100, 8)
  })
})

test.describe('fundos imobiliários por tipo', () => {
  const fund = (code: string, change: Partial<Investment> = {}) =>
    investment({ name: code, code, type: 'MUTUAL_FUND', ...change })

  test('acha os FIIs da B3 e do lançamento à mão', () => {
    expect(fiiType(fund('HGLG11'))).toBe('brick')
    expect(fiiType(fund('KNCR11'))).toBe('paper')
    // Recibo de subscrição e código só no nome.
    expect(fiiType(fund('KNCR12'))).toBe('paper')
    expect(
      fiiType(investment({ name: 'MXRF11 - MAXI RENDA', type: 'EQUITY' })),
    ).toBe('paper')
    // Fora da lista: é FII, mas sem tipo.
    expect(fiiType(fund('ZZZZ11', { type: 'EQUITY' }))).toBe('unknown')
    expect(
      fiiType(fund('ZZZZ11', { name: 'FUNDO DE INVESTIMENTO IMOBILIÁRIO Z' })),
    ).toBe('unknown')
    // Units, ações, ETFs e outros fundos não são FII.
    expect(fiiType(fund('TAEE11', { type: 'EQUITY' }))).toBeUndefined()
    expect(fiiType(fund('PETR4', { type: 'EQUITY' }))).toBeUndefined()
    expect(fiiType(fund('BOVA11', { type: 'ETF' }))).toBeUndefined()
    expect(fiiType(fund('', { name: 'Fundo Multi' }))).toBeUndefined()
  })

  test('a fatia dos FIIs é a soma dos tipos', () => {
    const slices = allocation([
      fund('HGLG11', { balance: 300 }),
      fund('KNCR11', { balance: 500 }),
      fund('MXRF11', { balance: 100, type: 'EQUITY' }),
      fund('PETR4', { balance: 200, type: 'EQUITY' }),
      investment({ balance: 400 }),
    ])
    expect(slices.map((s) => [s.label, s.balance])).toEqual([
      ['Fundos imobiliários', 900],
      ['Renda fixa', 400],
      ['Ações', 200],
    ])
    expect(slices[0].parts.map((p) => [p.type, p.balance])).toEqual([
      ['paper', 600],
      ['brick', 300],
    ])
  })

  test('classifica pelos informes da CVM', () => {
    const cnpj = (n: number) => `00.000.000/0001-0${n}`
    const month = { Data_Referencia: '2026-09-01', Versao: '1' }
    const row = (n: number) => ({ CNPJ_Fundo_Classe: cnpj(n), ...month })
    const general = (n: number, ticker: string, date = '2026-09-01') => ({
      ...row(n),
      Data_Referencia: date,
      Codigo_ISIN: `BR${ticker}CTF001`,
      Mercado_Negociacao_Bolsa: 'S',
    })
    const assets = (n: number, change: Record<string, string>) => ({
      ...row(n),
      Total_Investido: '100',
      ...change,
    })
    const { date, types } = classifyFunds({
      general: [
        general(1, 'AAAA'),
        general(2, 'BBBB'),
        general(3, 'CCCC'),
        general(4, 'DDDD'),
        general(5, 'EEEE'),
        // Preencheu o código do fundo 1 por engano, um mês depois.
        general(6, 'AAAA', '2026-10-01'),
      ],
      assets: [
        assets(1, { Direitos_Bens_Imoveis: '90', CRI: '10' }),
        assets(2, { CRI: '50', CRI_CRA: '30', FII: '20' }),
        // Tem só cotas do fundo 1, que controla: conta como tijolo.
        assets(3, { FII: '100' }),
        // Tem só cotas do fundo 2, uma parte pequena dele.
        assets(4, { FII: '100' }),
        assets(5, { Direitos_Bens_Imoveis: '50', CRI: '50' }),
        assets(6, { CRI: '100' }),
      ],
      extra: [1, 2, 3, 4, 5, 6].map((n) => ({
        ...row(n),
        Patrimonio_Liquido: n === 2 ? '10000' : '100',
      })),
      holdings: [
        [3, 1],
        [4, 2],
      ].map(([owner, held]) => ({
        CNPJ_Fundo_Classe: cnpj(owner),
        CNPJ_Emissor: `10${held}`,
        Data_Referencia: '2026-09-30',
        Versao: '1',
        Tipo: 'FII',
        Valor: '100',
      })),
      history: [],
    })
    expect(date).toBe('2026-09')
    expect(types).toEqual({
      AAAA: 'brick',
      BBBB: 'paper',
      CCCC: 'brick',
      DDDD: 'funds',
      EEEE: 'hybrid',
    })
  })
})

async function signUp(page: Page) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Teste Relatório')
  await page.getByLabel('E-mail').fill(`e2e+carteira.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('Imprimir relatório: baixa o PDF e guarda o aporte', async ({ page }) => {
  await signUp(page)
  await page.goto('/investimentos')
  const main = page.locator('main')
  await expect(main).toContainText('Nenhum investimento ainda')
  const print = page.getByRole('button', { name: 'Imprimir relatório' })
  await expect(print).toHaveCount(0)

  await page
    .getByRole('button', { name: 'Lançar investimento' })
    .first()
    .click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nome').fill('CDB Banco X')
  await form.getByLabel('Saldo atual (R$)').fill('12.000')
  await form.getByLabel('Taxa (opcional)').fill('110')
  await form.getByRole('button', { name: 'Lançar' }).click()
  await expect(form).toBeHidden()

  await page.setViewportSize({ width: 360, height: 740 })
  await print.click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel(/Quanto você investe por mês/)
  const button = dialog.getByRole('button', { name: 'Baixar PDF' })
  await field.fill('abc')
  await expect(button).toBeDisabled()
  await field.fill('500')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button.click(),
  ])
  expect(download.suggestedFilename()).toMatch(
    /^nummia-carteira-\d{4}-\d{2}-\d{2}\.pdf$/,
  )
  const file = await readFile(await download.path())
  expect(file.subarray(0, 5).toString()).toBe('%PDF-')
  await expect(dialog).toBeHidden()

  await print.click()
  await expect(field).toHaveValue('500')
})
