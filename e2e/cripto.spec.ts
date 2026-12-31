import { expect, test } from '@playwright/test'

/**
 * Cotação fixa e fictícia (1 BTC = R$ 400 mil): a da demonstração ou, com o back-end, a resposta
 * simulada abaixo, para o teste não depender do Mercado Bitcoin.
 */
test('bitcoin com quantidade tem o valor calculado pela cotação', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Dona de Bitcoin')
  await page.getByLabel('E-mail').fill(`e2e+cripto.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  const saved: Array<Record<string, unknown>> = []
  await page.route('**/api/investments', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      expect(body.balance).toBeUndefined()
      saved.push({
        ...body,
        id: '00000000-0000-4000-8000-000000000001',
        source: 'MANUAL',
        balance: Math.round(body.quantity * 400_000 * 100) / 100,
        updatedAt: new Date().toISOString(),
      })
      return route.fulfill({ status: 201, json: saved[0] })
    }
    if (route.request().method() === 'GET')
      return route.fulfill({ json: saved })
    return route.fallback()
  })
  await page.goto('/investimentos')

  await page
    .getByRole('button', { name: 'Lançar investimento' })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Tipo').selectOption('CRYPTO')
  await dialog.getByLabel('Nome').fill('Bitcoin Nubank')
  await dialog.getByLabel('Quantidade').fill('0,00123456')
  await dialog.getByRole('button', { name: 'Lançar' }).click()
  await expect(dialog.getByText('Digite o código da moeda')).toBeVisible()
  await dialog.getByLabel('Código').fill('BTC')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  await dialog.getByRole('button', { name: 'Lançar' }).click()

  await expect(page.getByText('0,00123456 un.')).toBeVisible()
  await expect(page.getByText('R$ 493,82').first()).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})
