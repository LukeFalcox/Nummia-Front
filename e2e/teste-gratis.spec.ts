import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Teste grátis do Premium nas telas. O back dos testes roda com PREMIUM_TRIAL_DAYS=0
 * (os outros specs conferem os limites do Grátis), então aqui a resposta do plano é
 * trocada; a regra em si é testada no back.
 */
test.use({ viewport: { width: 360, height: 740 } })

const iso = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000)
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  }).format(d)
}

async function planIs(page: Page, changes: Record<string, unknown>) {
  await page.unroute('**/api/billing/plan')
  await page.route('**/api/billing/plan', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: { ...(await response.json()), ...changes },
    })
  })
}

test('teste grátis: contagem no painel, tela Planos e fim do teste', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Teste Premium')
  await page.getByLabel('E-mail').fill(`e2e+trial${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText(/Premium grátis:/)).toBeHidden()

  await planIs(page, {
    plan: 'PREMIUM',
    premiumSource: 'TRIAL',
    trialEndsOn: iso(14),
  })
  await page.goto('/dashboard')
  await expect(page.getByText('Premium grátis: faltam 14 dias')).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360)
  await page.getByRole('button', { name: /Dispensar aviso do teste/ }).click()
  await page.reload()
  await expect(page.getByText('Saldo disponível')).toBeVisible()
  await expect(page.getByText(/Premium grátis:/)).toBeHidden()

  // nos últimos dias o aviso volta
  await planIs(page, {
    plan: 'PREMIUM',
    premiumSource: 'TRIAL',
    trialEndsOn: iso(1),
  })
  await page.reload()
  await expect(page.getByText('Premium grátis: falta 1 dia')).toBeVisible()

  await page.goto('/planos')
  await expect(page.getByText(/Teste grátis do Premium até/)).toBeVisible()
  await page.getByRole('button', { name: 'Assinar o Premium' }).click()
  await expect(
    page.getByRole('dialog').getByText(/A primeira cobrança vence em/),
  ).toBeVisible()

  await planIs(page, { trialEndsOn: iso(-1) })
  await page.goto('/planos')
  await expect(page.getByText(/Seu teste grátis terminou em/)).toBeVisible()

  await planIs(page, { plan: 'PREMIUM', premiumSource: 'FAMILY' })
  await page.goto('/planos')
  await expect(
    page.getByText(/Você usa o Premium da conta família/),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Assinar|Reativar/ }),
  ).toBeHidden()
})
