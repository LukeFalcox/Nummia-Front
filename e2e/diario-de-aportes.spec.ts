import { expect, test } from '@playwright/test'
import { estimate, goalGain, readDraft } from '../src/features/goals/diary'

/** Diário de aportes, em Metas: as contas e a tela. */

test('estimativa: cada investimento rende a sua taxa', () => {
  const items = [{ amount: 1000, annualRate: 10 }, { amount: 500 }]
  expect(estimate(items, 24, false)).toMatchObject({ invested: 1500 })
  // 1.000 × 1,1² + 500 sem taxa
  expect(estimate(items, 24, false).balance).toBeCloseTo(1710, 6)

  // Repetindo no começo de cada mês, o primeiro rende 12 meses e o último, 1.
  const i = 1.1 ** (1 / 12)
  let expected = 0
  for (let held = 1; held <= 12; held++) expected += 1000 * i ** held
  const year = estimate([{ amount: 1000, annualRate: 10 }], 12, true)
  expect(year.invested).toBe(12_000)
  expect(year.balance).toBeCloseTo(expected, 6)
})

test('plano com campo inválido não é gravado', () => {
  const item = { id: '1', name: 'CDB', amount: '1.000,50', rate: '' }
  expect(readDraft({ total: '5.000', note: ' ', items: [item] })).toEqual({
    totalAmount: 5000,
    note: undefined,
    items: [{ name: 'CDB', amount: 1000.5 }],
  })
  for (const bad of [{ amount: 'abc' }, { amount: '-1' }, { rate: '101' }])
    expect(
      readDraft({ total: '', note: '', items: [{ ...item, ...bad }] }),
    ).toBeUndefined()
})

test('planeja o mês, marca o que investiu, repete no seguinte e cabe no celular', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Pessoa do Diário')
  await page.getByLabel('E-mail').fill(`e2e+diario${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/metas')
  await page.getByRole('tab', { name: 'Diário de aportes' }).click()
  await expect(page).toHaveURL(/aba=diario/)
  const main = page.getByRole('main')
  const add = page.getByRole('button', { name: 'Adicionar investimento' })
  const status = main.getByRole('status')

  await page.getByLabel(/vou investir/).fill('5.000')
  await add.click()
  await page.getByLabel('Investimento', { exact: true }).fill('Tesouro Selic')
  // O valor novo começa com o que falta dividir.
  await expect(page.getByLabel('Valor (R$)')).toHaveValue('5.000')
  await page.getByLabel('Valor (R$)').fill('3.000')
  await page.getByLabel('% ao ano').fill('10')
  await expect(main).toContainText('Falta dividir R$ 2.000,00')
  await page.getByRole('tab', { name: '1 ano', exact: true }).click()
  await expect(main).toContainText('R$ 3.300,00')

  await add.click()
  await page.getByLabel('Investimento', { exact: true }).nth(1).fill('FIIs')
  await expect(main).toContainText('Tudo dividido.')
  await expect(main).toContainText('1 investimento está sem taxa')
  await page.getByLabel('Já investi em Tesouro Selic').check()
  await page.getByLabel('Investi (R$)').fill('2.900')
  await page.getByLabel('Anotação do mês').fill('Primeiro plano')
  await expect(main).toContainText('Investido: R$ 2.900,00 de R$ 5.000,00')
  await expect(status).toHaveText('Salvo')

  // Campo inválido avisa e não grava por cima do que estava certo.
  await page.getByLabel('% ao ano').nth(1).fill('abc')
  await expect(status).toContainText('Corrija o campo')
  await page.getByLabel('% ao ano').nth(1).fill('8')
  await expect(status).toHaveText('Salvo')

  // Sair logo depois de digitar também grava.
  await page.getByLabel('Anotação do mês').fill('Mudei de ideia')
  await page.getByRole('tab', { name: 'Minhas metas' }).click()
  await page.getByRole('tab', { name: 'Diário de aportes' }).click()
  await expect(page.getByLabel('Anotação do mês')).toHaveValue('Mudei de ideia')
  await page.reload()
  await expect(page.getByLabel('Anotação do mês')).toHaveValue('Mudei de ideia')
  await expect(page.getByLabel('Investi (R$)')).toHaveValue('2.900')

  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await page.getByRole('button', { name: /^Repetir o plano de/ }).click()
  await expect(
    page.getByLabel('Investimento', { exact: true }).nth(1),
  ).toHaveValue('FIIs')
  await expect(page.getByLabel('Anotação do mês')).toHaveValue('')
  await expect(main).toContainText('Investido: R$ 0,00 de R$ 5.000,00')
  await expect(status).toHaveText('Salvo')

  // Valores no limite e nome longo, nas larguras de celular.
  await page.getByLabel(/vou investir/).fill('999.999.999,99')
  await page.getByLabel('Valor (R$)').first().fill('999.999.999,99')
  await page
    .getByLabel('Investimento', { exact: true })
    .first()
    .fill('CDB Banco de Nome Muito Comprido S.A.')
  await page.getByLabel(/^Já investi em CDB/).check()
  await page.getByRole('tab', { name: '10 anos' }).click()
  await page.getByRole('tab', { name: 'Repetindo todo mês' }).click()
  await page.locator('summary').click()
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 })
    const wide = await page.evaluate(() => {
      document.getElementById('app')!.style.overflowX = 'visible'
      return [
        document.documentElement,
        ...document.querySelectorAll('[data-slot="card"]'),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.textContent.slice(0, 40))
    })
    expect(wide, `em ${width}px`).toEqual([])
  }
  await expect(status).toHaveText('Salvo')
})

test('expectativa da meta: o que já foi investido não conta duas vezes', () => {
  const plan = {
    totalAmount: 1500,
    items: [
      { name: 'CDB', amount: 1000, annualRate: 10, investedAmount: 1000 },
      { name: 'FIIs', amount: 500 },
    ],
  }
  // Meta com aporte à mão: 1.100 + 500. Ligada à carteira: os 1.000 já estão nela.
  expect(goalGain(plan, 12, false, false)).toBeCloseTo(1600, 6)
  expect(goalGain(plan, 12, false, true)).toBeCloseTo(600, 6)
})

test('escolhe a meta embaixo do gráfico e a barra é só expectativa', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Pessoa das Metas')
  await page
    .getByLabel('E-mail')
    .fill(`e2e+expectativa${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/metas?aba=diario')
  const main = page.getByRole('main')
  await expect(main).toContainText('Crie uma meta')
  await page.goto('/metas')
  for (const [name, target] of [
    ['Viagem', '12.000'],
    ['Reserva de Emergência com Nome Bem Comprido da Família', '999.999.999'],
  ]) {
    await page.getByRole('button', { name: 'Nova meta' }).first().click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Nome da meta').fill(name)
    await form.getByLabel('Valor alvo (R$)').fill(target)
    await form.getByRole('button', { name: 'Criar meta' }).click()
    await expect(form).toBeHidden()
  }

  await page.getByRole('tab', { name: 'Diário de aportes' }).click()
  await page.getByLabel(/vou investir/).fill('1.000')
  await page.getByRole('button', { name: 'Adicionar investimento' }).click()
  await page.getByLabel('Investimento', { exact: true }).fill('Poupança')
  await page.getByRole('tab', { name: '1 ano', exact: true }).click()
  await page.getByLabel('Meta para atingir').selectOption('Viagem')
  await expect(main).toContainText('R$ 1.000,00 (8,3%)')
  await page.getByRole('tab', { name: 'Repetindo todo mês' }).click()
  await expect(main).toContainText('R$ 12.000,00 (100%)')
  await expect(main).toContainText('você chega à meta em 1 ano')
  await expect(main.getByRole('status')).toHaveText('Salvo')

  // A escolha fica guardada, e a meta de verdade continua em zero.
  await page.getByLabel('Meta para atingir').selectOption({ index: 1 })
  const chosen = await page.getByLabel('Meta para atingir').inputValue()
  await page.reload()
  await expect(page.getByLabel('Meta para atingir')).toHaveValue(chosen)
  await page.setViewportSize({ width: 320, height: 740 })
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('[data-slot="card"]')].some(
      (e) => e.scrollWidth > e.clientWidth + 1,
    ),
  )
  expect(wide).toBe(false)
  await page.getByRole('tab', { name: 'Minhas metas' }).click()
  await expect(main).toContainText('R$ 0,00')
  await expect(main).not.toContainText('R$ 1.000,00')
})
