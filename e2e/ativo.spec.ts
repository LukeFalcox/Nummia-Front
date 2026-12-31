import { expect, test } from '@playwright/test'

/** Roda também no modo demonstração, sem back-end. */
test('clicar em um investimento abre a tela dele', async ({ page }) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Investidora Curiosa')
  await page.getByLabel('E-mail').fill(`e2e+ativo.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/investimentos')
  await page
    .getByRole('button', { name: 'Lançar investimento' })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill('CDB de teste')
  await dialog.getByLabel('Saldo atual (R$)').fill('1.100,00')
  await dialog.getByLabel('Valor aplicado (R$, opcional)').fill('1.000,00')
  await dialog.getByLabel('Taxa (opcional)').fill('110')
  await dialog.getByRole('button', { name: 'Lançar' }).click()
  await expect(dialog).toBeHidden()

  // O menu da linha continua funcionando por cima do link.
  await page.getByRole('button', { name: 'Ações de CDB de teste' }).click()
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: 'CDB de teste' }).click()
  await expect(page).toHaveURL(/\/investimentos\/[\w-]+$/)
  await expect(
    page.getByRole('heading', { level: 1, name: 'CDB de teste' }),
  ).toBeVisible()
  await expect(
    page.getByRole('definition').getByText('110% do CDI'),
  ).toBeVisible()
  await expect(page.getByText('+ R$ 100,00')).toBeVisible()

  await page.getByRole('link', { name: 'Investimentos' }).last().click()
  await expect(page).toHaveURL(/\/investimentos$/)
})
