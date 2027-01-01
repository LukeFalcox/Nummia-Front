import { expect, test } from '@playwright/test'
import type { InvestmentHistory, InvestmentIncome } from '../src/api/types'
import { historyPoints } from '../src/features/investments/portfolio-history'

/** Gráfico de investido e proventos da carteira. Todos os números são fictícios. */

const months = (count: number): InvestmentHistory['months'] =>
  Array.from({ length: count }, (_, i) => ({
    // Termina em dezembro de 2026.
    month: new Date(Date.UTC(2026, 12 - count + i, 1))
      .toISOString()
      .slice(0, 7),
    invested: (i + 1) * 1000,
    income: i * 50,
  }))

test('histórico longo vira uma barra por ano, com o último mês de cada um', () => {
  expect(historyPoints(months(30), 'year').points).toHaveLength(12)
  expect(historyPoints(months(20), 'all').points).toHaveLength(20)
  const long = historyPoints(months(30), 'all')
  expect(long.byYear).toBe(true)
  expect(long.points.map((p) => p.month)).toEqual([
    '2024-12',
    '2025-12',
    '2026-12',
  ])
})

test('a carteira mostra o investido com os proventos em cima', async ({
  page,
}) => {
  const history = { months: months(30), excluded: ['ABCD11', 'WXYZ3'] }
  history.months[29].invested = 123_456_789.01
  const income: InvestmentIncome = {
    from: '2024-07-01',
    to: '2026-12-20',
    last12Months: 600,
    monthlyAverage: 50,
    months: months(12).map((m) => ({ month: m.month, amount: 50 })),
    assets: [],
    forecast: [],
    history,
  }
  await page.route('**/api/investments/income', (route) =>
    route.fulfill({
      json: income,
      headers: {
        'Access-Control-Allow-Origin': new URL(page.url()).origin,
        'Access-Control-Allow-Credentials': 'true',
      },
    }),
  )
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Investidora Antiga')
  await page.getByLabel('E-mail').fill(`e2e+hist.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/investimentos')
  const card = page
    .locator('[data-slot=card]')
    .filter({ hasText: 'Investido e proventos' })
  await expect(card.getByText('R$ 123.456.789,01')).toBeVisible()
  await expect(card.getByText('R$ 1.450,00')).toBeVisible()
  await expect(card.getByText(/Fora do gráfico: ABCD11, WXYZ3/)).toBeVisible()
  await card.getByRole('tab', { name: 'Tudo' }).click()
  await expect(card.getByText('2025', { exact: true })).toBeVisible()

  // Nada vaza no celular, nem com valor de milhões.
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 800 })
    // O gráfico só se ajusta um instante depois de a tela mudar.
    await expect
      .poll(
        () =>
          card.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return [...el.querySelectorAll('*')]
              .filter((c) => c.getBoundingClientRect().right > box.right + 1)
              .map((c) => c.textContent)
          }),
        `${width}px`,
      )
      .toEqual([])
  }
})
