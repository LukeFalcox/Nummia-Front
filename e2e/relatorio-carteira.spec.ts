import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Goal, Investment, InvestmentIncome } from '../src/api/types'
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
