import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  balanceForMonthlyIncome,
  inflationPlus,
  monthlyToBalance,
  monthsToBalance,
  percentOfCdi,
  presentValue,
  regressiveTax,
  simulate,
  simulateDividends,
} from '../src/features/investments/calculators'

/** Calculadoras de Metas: as contas e a tela. */

test.describe('contas', () => {
  test('juros compostos batem com a fórmula', () => {
    const plan = { initial: 1000, monthly: 300, months: 120 }
    const i = 1.09 ** (1 / 12) - 1
    const expected = 1000 * (1 + i) ** 120 + (300 * ((1 + i) ** 120 - 1)) / i
    const result = simulate(plan, 9)
    expect(result.gross).toBeCloseTo(expected, 4)
    expect(result.net).toBe(result.gross)
    expect(result.invested).toBe(37_000)
    expect(result.points).toHaveLength(11)
    // Sem taxa, só o que foi investido.
    expect(simulate(plan, 0).net).toBe(37_000)
  })

  test('imposto segue a tabela regressiva, aporte por aporte', () => {
    expect([1, 5, 6, 11, 12, 23, 24].map(regressiveTax)).toEqual([
      0.225, 0.225, 0.2, 0.2, 0.175, 0.175, 0.15,
    ])
    const single = { initial: 10_000, monthly: 0, months: 24 }
    // 10% ao ano por 2 anos: rende 2.100 e paga 15%.
    expect(simulate(single, 10, { tax: 'regressive' }).net).toBeCloseTo(
      11_785,
      4,
    )
    // Em 1 ano: o inicial paga 17,5%; o aporte do 1º mês rende 11 meses e paga 20%.
    const i = 1.1 ** (1 / 12)
    let tax = 1000 * 0.1 * 0.175
    for (let held = 0; held < 12; held++)
      tax += 100 * (i ** held - 1) * (held < 6 ? 0.225 : 0.2)
    expect(
      simulate({ initial: 1000, monthly: 100, months: 12 }, 10, {
        tax: 'regressive',
      }).incomeTax,
    ).toBeCloseTo(tax, 6)
  })

  test('LCI/LCA nova paga 5%; a antiga segue isenta, menos nos aportes', () => {
    const plan = { initial: 10_000, monthly: 0, months: 12 }
    expect(simulate(plan, 10, { tax: 'lci' }).net).toBeCloseTo(10_950, 4)
    expect(simulate(plan, 10, { tax: 'lciInitialExempt' }).net).toBeCloseTo(
      11_000,
      4,
    )
    const withMonthly = { ...plan, monthly: 100 }
    const onlyMonthly = { ...withMonthly, initial: 0 }
    expect(
      simulate(withMonthly, 10, { tax: 'lciInitialExempt' }).incomeTax,
    ).toBeCloseTo(simulate(onlyMonthly, 10, { tax: 'lci' }).incomeTax, 6)
  })

  test('taxa da B3: Tesouro Selic é isento até R$ 10 mil', () => {
    const small = { initial: 5000, monthly: 0, months: 12 }
    expect(simulate(small, 10, { custody: 'selic' }).custodyFee).toBe(0)
    // Sem render, é 0,20% ao ano sobre o saldo; no Selic, só sobre o excesso.
    const big = { initial: 30_000, monthly: 0, months: 12 }
    expect(simulate(big, 0, { custody: 'treasury' }).custodyFee).toBeCloseTo(60)
    expect(simulate(big, 0, { custody: 'selic' }).custodyFee).toBeCloseTo(40)
  })

  test('CDI, IPCA+ e valor de hoje', () => {
    expect(percentOfCdi(13.65, 100)).toBeCloseTo(13.65, 8)
    expect(percentOfCdi(13.65, 0)).toBe(0)
    expect(inflationPlus(5, 7)).toBeCloseTo(12.35, 8)
    expect(presentValue(110, 10, 12)).toBeCloseTo(100, 8)
  })

  test('proventos: renda, reinvestimento e tempo até a meta', () => {
    const plan = { initial: 12_000, monthly: 0, months: 12 }
    const kept = simulateDividends(plan, {
      yield: 10,
      growth: 0,
      reinvest: false,
    })
    expect(kept.balance).toBe(12_000)
    expect(kept.received).toBeCloseTo(1200, 6)
    expect(kept.monthlyIncome).toBeCloseTo(100, 6)
    const rates = { yield: 12, growth: 0, reinvest: true }
    expect(simulateDividends(plan, rates).balance).toBeCloseTo(
      12_000 * 1.01 ** 12,
      6,
    )
    expect(balanceForMonthlyIncome(1000, 10)).toBeCloseTo(120_000, 6)
    expect(balanceForMonthlyIncome(1000, 0)).toBeUndefined()
    const stopped = { yield: 0, growth: 0, reinvest: true }
    expect(monthsToBalance({ initial: 0, monthly: 100 }, stopped, 1000)).toBe(
      10,
    )
    expect(
      monthsToBalance({ initial: 0, monthly: 0 }, rates, 1000),
    ).toBeUndefined()
  })
})

test('aporte para cumprir a meta no prazo', () => {
  const plan = { initial: 5000, months: 120 }
  for (const rates of [
    { yield: 10, growth: 2, reinvest: true },
    { yield: 10, growth: 0, reinvest: false },
  ]) {
    const monthly = monthlyToBalance(plan, rates, 480_000)
    const reached = simulateDividends({ ...plan, monthly }, rates)
    expect(reached.monthlyIncome).toBeGreaterThanOrEqual(4000)
    // Um centavo a menos por mês já não chega.
    const short = simulateDividends({ ...plan, monthly: monthly - 0.01 }, rates)
    expect(short.monthlyIncome).toBeLessThan(4000)
  }
  // Já tem o bastante: não precisa aportar.
  expect(
    monthlyToBalance(
      { initial: 1000, months: 12 },
      { yield: 0, growth: 0, reinvest: true },
      500,
    ),
  ).toBe(0)
})

async function signUp(page: Page) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Teste Calculadoras')
  await page
    .getByLabel('E-mail')
    .fill(`e2e+calculadoras.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('calculadoras no Simular das metas: calcula, valida e cabe no celular', async ({
  page,
}) => {
  await signUp(page)
  await page.goto('/metas')
  await page.getByRole('button', { name: 'Simular', exact: true }).click()
  await expect(page).toHaveURL(/simular=true/)
  const main = page.getByRole('dialog')

  // 9% ao ano por 10 anos, sem aportes: 1.000 × 1,09^10
  await page.getByLabel('Aporte por mês (R$)').fill('')
  await expect(main).toContainText('R$ 2.367,36')
  await page.getByLabel('Taxa (% ao ano)').fill('abc')
  await expect(main).toContainText('Informe um número entre 0 e 100.')
  await expect(main).toContainText('Preencha os campos para ver o resultado.')
  await page.getByLabel('Taxa (% ao ano)').fill('9')

  // Valores no limite em cada calculadora, nas larguras de celular.
  await page.getByLabel('Valor inicial (R$)').fill('999.999.999,99')
  await page.getByLabel('Aporte por mês (R$)').fill('9.999.999,99')
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 })
    for (const name of [
      'Juros compostos',
      'Tesouro Direto',
      'CDB x LCI/LCA',
      'Proventos',
    ]) {
      await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
      await expect(main).toContainText('Você investiu')
      await page.locator('summary').click()
      const wide = await page.evaluate(() => {
        document.getElementById('app')!.style.overflowX = 'visible'
        const dialog = document.querySelector('[role="dialog"]')!
        const cards = [...document.querySelectorAll('[data-slot="card"]')]
        return (
          document.documentElement.scrollWidth > window.innerWidth ||
          dialog.scrollWidth > dialog.clientWidth ||
          cards.some((c) => c.scrollWidth > c.clientWidth + 1)
        )
      })
      expect(wide, `${name} em ${width}px`).toBe(false)
    }
  }

  // Os valores digitados continuam ao trocar de calculadora.
  await expect(page.getByLabel('Valor inicial (R$)')).toHaveValue(
    '999.999.999,99',
  )
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(main).toBeHidden()
  await expect(page).toHaveURL(/\/metas$/)
})

test('meta x prazo: mostra quanto da meta de renda é alcançado', async ({
  page,
}) => {
  await signUp(page)
  // O endereço antigo abre o Simular das metas.
  await page.goto('/investimentos?aba=calculadoras')
  await expect(page).toHaveURL(/\/metas\?simular=true$/)
  await page.getByRole('button', { name: /^Proventos/ }).click()
  const main = page.getByRole('dialog')

  // Sem aporte nem reinvestimento: R$ 326.400 a 10% ao ano pagam R$ 2.720 por mês.
  await page.getByLabel('Meta de renda por mês (R$)').fill('4.000')
  await page.getByLabel('Valor inicial (R$)').fill('326.400')
  await page.getByLabel('Aporte por mês (R$)').fill('')
  await page.getByRole('switch', { name: 'Reinvestir os proventos' }).click()
  await expect(
    page.getByRole('img', { name: '68% da meta em 10 anos' }),
  ).toBeVisible()
  await expect(main).toContainText('Faltam R$ 1.280,00.')
  await expect(main).toContainText('R$ 480.000,00 investidos')
  // Faltam R$ 153.600 em 120 aportes.
  await expect(main).toContainText('invista R$ 1.280,00 por mês')

  await page.getByLabel('Aporte por mês (R$)').fill('1.280')
  await expect(main).toContainText('Meta concluída em 10 anos')
  await expect(
    page.getByRole('img', { name: '100% da meta em 10 anos' }),
  ).toBeVisible()
})

test('simular a partir de uma meta começa com os números dela', async ({
  page,
}) => {
  await signUp(page)
  await page.goto('/metas')
  await page.getByRole('button', { name: 'Nova meta' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome da meta').fill('Viagem')
  await dialog.getByLabel('Valor alvo (R$)').fill('9000')
  await dialog.getByLabel('Já guardado (R$)').fill('1500')
  await dialog.getByRole('button', { name: 'Criar meta' }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'Simular Viagem' }).click()
  await expect(dialog).toContainText('hoje: R$ 1.500,00 de R$ 9.000,00')
  await expect(dialog.getByLabel('Valor inicial (R$)')).toHaveValue('1500')
})
