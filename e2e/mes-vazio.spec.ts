import { expect, test } from '@playwright/test'

/** No começo do mês, a Home segue o mês escolhido e Movimentações diz onde estão os lançamentos. */
test('mês sem lançamentos', async ({ page }) => {
  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 15)
  const iso = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-15`
  const name = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(last)

  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Ana Souza')
  await page
    .getByLabel('E-mail')
    .fill(`e2e+mes.vazio.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Padaria do mês passado')
  await dialog.getByLabel('Valor (R$)').fill('12,50')
  await dialog.getByLabel('Data').fill(iso)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByText(/^Nada em .* ainda$/)).toBeVisible()
  await expect(page.getByText('Padaria do mês passado')).toBeHidden()

  await page.getByRole('link', { name: 'Ver todas' }).click()
  await page.getByRole('button', { name: `Ver ${name}` }).click()
  await expect(page.getByText('Padaria do mês passado')).toBeVisible()
})
