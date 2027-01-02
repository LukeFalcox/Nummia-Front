import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Extratos automáticos: as respostas da API são simuladas, porque dependem de um banco conectado. */

const SUGGESTION = { enable: true, startDate: '2026-01-10' }

function feeds(on: boolean, twice = false) {
  return [
    {
      id: 'f1',
      connectionId: 'c1',
      institution: 'Cooperativa de Crédito dos Servidores do Vale do Paraíba',
      name: 'Conta',
      number: '0001/1234567-8',
      kind: 'BANK',
      balance: 12345678.9,
      ...(on
        ? { accountId: 'a1', accountName: 'Conta conjunta da família inteira' }
        : {}),
      ...(twice
        ? { duplicate: { accountId: 'a2', accountName: 'Conta bancária' } }
        : {}),
      suggestion: { ...SUGGESTION, newName: 'Banco', newType: 'CHECKING' },
    },
    {
      id: 'f2',
      connectionId: 'c1',
      institution: 'Banco Exemplo',
      name: 'Cartão',
      number: '4321',
      kind: 'CREDIT',
      balance: 250,
      suggestion: {
        ...SUGGESTION,
        enable: false,
        newName: 'Cartão Exemplo',
        newType: 'CREDIT_CARD',
      },
    },
  ]
}

async function signUp(page: Page) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Ana Souza')
  await page.getByLabel('E-mail').fill(`e2e+extratos.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('liga, atualiza e desliga o extrato automático', async ({ page }) => {
  let on = false
  let twice = false
  const sent: Array<unknown> = []
  const json = (body: unknown) => ({
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': 'http://localhost:5173',
      'access-control-allow-credentials': 'true',
    },
    body: JSON.stringify(body),
  })
  await page.route('**/api/open-finance/feeds**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.continue()
    if (request.url().endsWith('/activate')) {
      sent.push(request.postDataJSON())
      on = true
      return route.fulfill(json({ created: 2, matched: 1, converted: 0 }))
    }
    if (request.url().endsWith('/f1/merge')) {
      twice = false
      return route.fulfill(json({ created: 0, matched: 9, converted: 1 }))
    }
    if (request.url().endsWith('/sync'))
      return route.fulfill(json({ created: 0, matched: 0, converted: 0 }))
    if (request.method() === 'DELETE') {
      sent.push(new URL(request.url()).search)
      on = false
      return route.fulfill({ ...json(null), status: 204, body: '' })
    }
    return route.fulfill(json(feeds(on, twice)))
  })

  await signUp(page)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/contas')

  await page.getByRole('button', { name: 'Escolher contas' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Trazer desde')).toHaveValue('2026-01-10')
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    'a janela cabe em 320 px',
  ).toBe(true)
  await dialog
    .getByRole('button', { name: 'Ligar e trazer lançamentos' })
    .click()
  await expect(page.getByRole('status')).toHaveText(
    '2 lançamentos novos. 1 já estava no Nummia e não foi repetido.',
  )
  expect(sent[0]).toEqual({
    feeds: [{ feedId: 'f1', startDate: '2026-01-10' }],
  })

  await expect(page.getByText('Cai em Conta conjunta')).toBeVisible()
  expect(
    await page.evaluate(() => {
      document.getElementById('app')!.style.overflowX = 'visible'
      return document.documentElement.scrollWidth
    }),
  ).toBeLessThanOrEqual(320)

  await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Nenhum lançamento novo.')

  twice = true
  await page.reload()
  await expect(page.getByText('está contando em dobro')).toBeVisible()
  expect(
    await page.evaluate(() => {
      document.getElementById('app')!.style.overflowX = 'visible'
      return document.documentElement.scrollWidth
    }),
  ).toBeLessThanOrEqual(320)
  await page.getByRole('button', { name: /^Juntar e tirar/ }).click()
  await expect(page.getByRole('status')).toContainText('só em Conta bancária')
  await expect(page.getByText('está contando em dobro')).toBeHidden()

  await page.getByRole('button', { name: /^Desligar Cooperativa/ }).click()
  await page.getByRole('button', { name: 'Desligar e apagar' }).click()
  await expect(
    page.getByRole('button', { name: 'Escolher contas' }),
  ).toBeVisible()
  expect(sent[1]).toBe('?removeTransactions=true')
})

test('ao ligar, oferece as contas de toda a casa', async ({ page }) => {
  const json = (body: unknown) => ({
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': 'http://localhost:5173',
      'access-control-allow-credentials': 'true',
    },
    body: JSON.stringify(body),
  })
  const account = (
    id: string,
    name: string,
    type: string,
    balance: number,
  ) => ({
    id,
    name,
    type,
    initialBalance: balance,
    currentBalance: balance,
    archived: false,
  })
  const house = [
    account('a1', 'Conta da casa', 'CHECKING', 100),
    account('a2', 'Corretora', 'INVESTMENT', 900),
  ]
  await signUp(page)
  await page.route('**/api/open-finance/feeds**', (route) =>
    route.fulfill(json(feeds(false))),
  )
  await page.route('**/api/accounts?**', (route) =>
    route.fulfill(
      json(
        new URL(route.request().url()).searchParams.has('person') ? [] : house,
      ),
    ),
  )

  await page.goto('/contas')
  // O dinheiro da corretora é investimento, não saldo em contas.
  const total = page.locator('[data-slot=stat]', { hasText: 'Saldo em contas' })
  await expect(total).toContainText('R$ 100,00')
  await expect(total).toContainText('Sem contas de investimento')

  await page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem('nummia.user')!)
    sessionStorage.setItem('nummia.personFilter', `${user.id}|SHARED`)
  })
  await page.reload()
  await expect(page.getByText('Nenhuma conta neste filtro')).toBeVisible()
  await page.getByRole('button', { name: 'Escolher contas' }).click()
  await expect(
    page.getByRole('dialog').getByLabel('Lançar em').locator('option'),
  ).toHaveText([/^Criar conta/, 'Conta da casa', 'Corretora'])
})
