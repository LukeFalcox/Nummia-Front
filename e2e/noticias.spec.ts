import { expect, test } from '@playwright/test'

/** Roda também no modo demonstração, sem back-end. */
test('a aba de notícias abre pelo endereço e o aviso é escolha da pessoa', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Leitora de Notícias')
  await page.getByLabel('E-mail').fill(`e2e+noticias.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/investimentos')
  await page.getByRole('tab', { name: 'Notícias' }).click()
  await expect(page).toHaveURL(/aba=noticias/)
  await expect(page.getByText('Manchetes do InfoMoney')).toBeVisible()

  const alerts = page.getByRole('switch', { name: 'Receber nas notificações' })
  await expect(alerts).not.toBeChecked()
  await alerts.click()
  await expect(alerts).toBeChecked()

  const topic = page.getByRole('button', { name: 'Tesouro Direto' })
  await topic.click()
  await expect(topic).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('alert')).toHaveCount(0)

  // Conta nova não tem investimentos: o filtro explica o que falta.
  await topic.click()
  await page.getByRole('tab', { name: 'Meus investimentos' }).click()
  await expect(
    page.getByText('Nenhuma notícia dos seus investimentos'),
  ).toBeVisible()
})
