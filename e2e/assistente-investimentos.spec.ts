import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Assistente: explica investimentos e calcula o aporte pela divisão que a pessoa escolheu. */

async function signUp(page: Page) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Ana Teste')
  await page.getByLabel('E-mail').fill(`e2e+assist${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText('Qual foi seu último gasto?')).toBeVisible()
}

async function ask(page: Page, question: string) {
  await page.getByLabel('Mensagem').fill(question)
  await page.getByLabel('Mensagem').press('Enter')
}

test('explica no modo fácil e calcula o aporte', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await signUp(page)
  await page.goto('/assistente')

  await page
    .getByRole('button', { name: 'Explica fundo imobiliário no modo fácil' })
    .click()
  // A explicação aparece pelo começo.
  await expect(
    page.getByText('Fundo imobiliário do jeito fácil'),
  ).toBeInViewport()

  await ask(page, 'Quero 50% renda fixa, 30% FIIs e 20% ações')
  await expect(page.getByText('Anotei a sua divisão')).toBeVisible()
  await ask(page, 'vou aportar 500')
  await expect(page.getByText('R$ 250,00')).toBeVisible()
  await expect(page.getByText('R$ 150,00')).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})
