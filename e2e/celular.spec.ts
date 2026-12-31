import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** No celular, nada pode passar da largura da tela nem sair das caixas. */

test.use({ viewport: { width: 360, height: 740 }, isMobile: true })

const PAGES = [
  '/dashboard',
  '/movimentacoes',
  '/relatorios',
  '/contas',
  '/contas-a-pagar',
  '/categorias',
  '/metas',
  '/investimentos',
  '/investimentos?aba=calculadoras',
  '/investimentos?aba=noticias',
  '/planos',
  '/configuracoes',
]

/** O que vaza da tela ou da caixa, sem a proteção do #app que esconderia o problema. */
function overflows(page: Page) {
  return page.evaluate(() => {
    document.getElementById('app')!.style.overflowX = 'visible'
    const found: Array<string> = []
    const root = document.documentElement
    if (root.scrollWidth > 360) found.push(`página com ${root.scrollWidth}px`)
    for (const card of document.querySelectorAll(
      '[data-slot="card"], [data-slot="stat"]',
    ))
      if (card.scrollWidth > card.clientWidth + 1)
        found.push(`caixa "${card.textContent.slice(0, 40)}"`)
    return found
  })
}

test('valores altos e nomes longos cabem em todas as telas', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Maximiliano Albuquerque de Vasconcelos')
  await page
    .getByLabel('E-mail')
    .fill(`e2e+celular.nome.bem.comprido.de.verdade.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel('Descrição')
    .fill('Pagamento Transferência Enviada Pelo Pix Comércio Eletrônico')
  await dialog.getByLabel('Valor (R$)').fill('123.456.789,01')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()

  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('main .animate-pulse')).toHaveCount(0)
    expect(await overflows(page), path).toEqual([])
  }

  // A tela de um investimento, aberta pela lista.
  await page.goto('/investimentos')
  await page
    .getByRole('button', { name: 'Lançar investimento' })
    .first()
    .click()
  await dialog.getByLabel('Nome').fill('CDB Banco de Nome Muito Comprido S.A.')
  await dialog.getByLabel('Saldo atual (R$)').fill('123.456.789,01')
  await dialog.getByLabel('Valor aplicado (R$, opcional)').fill('98.765.432,10')
  await dialog.getByRole('button', { name: 'Lançar' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('link', { name: /^CDB Banco de Nome/ }).click()
  await expect(page.getByText('Você tem')).toBeVisible()
  expect(await overflows(page), 'investimento').toEqual([])
})
