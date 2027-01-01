import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Aplicação e transferência para si não são gasto: na importação e nos lançamentos antigos. */

const person = 'Ana Teste'
const today = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
}).format(new Date())

async function signUp(page: Page, label: string) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill(person)
  await page.getByLabel('E-mail').fill(`e2e+${label}${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText('Qual foi seu último gasto?')).toBeVisible()
}

async function addTransaction(page: Page, description: string, value: string) {
  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill(description)
  await dialog.getByLabel('Valor (R$)').fill(value)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
}

/** Valor do quadro "Despesas do mês" em Movimentações. */
const expenses = (page: Page) =>
  page.locator('[data-slot=stat]', { hasText: 'Despesas do mês' })

test('importar extrato: aplicação e envio para a corretora ficam fora das despesas', async ({
  page,
}) => {
  await signUp(page, 'proprio')
  await page.goto('/movimentacoes')
  await page.getByRole('button', { name: 'Importar extrato' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Data;Descrição;Valor',
        `${today};Mercado Central;-150,00`,
        `${today};Aplicação RDB;-2.000,00`,
        `${today};Transferência enviada pelo Pix - ANA MARIA TESTE - XP INVESTIMENTOS CCTVM;-1.000,00`,
      ].join('\n'),
      'utf-8',
    ),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await expect(
    dialog.getByLabel('Aplicação RDB fica fora dos totais'),
  ).toBeChecked()
  await expect(
    dialog.getByLabel(/ANA MARIA TESTE.* fica fora dos totais/),
  ).toBeChecked()
  await expect(dialog.getByText('Fora dos totais: não conta')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click()
  await expect(dialog).toBeHidden()

  await expect(expenses(page)).toContainText('150,00')
  await expect(page.getByText(/Fora dos totais/)).toHaveCount(2)
  await page.goto('/dashboard')
  await expect(
    page.getByText(/Fora das despesas: R\$\s3\.000,00/),
  ).toBeVisible()
})

test('criptomoedas e Pix no crédito ficam fora dos totais', async ({
  page,
}) => {
  await signUp(page, 'cripto')
  await page.goto('/movimentacoes')
  await addTransaction(page, 'Mercado Central', '150,00')
  await addTransaction(page, 'Compra de criptomoedas', '80,00')
  await expect(expenses(page)).toContainText('230,00')
  await page.getByRole('button', { name: 'Conferir' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Tirar 1 dos totais' }).click()
  await expect(dialog).toBeHidden()
  await expect(expenses(page)).toContainText('150,00')

  await page.getByRole('button', { name: 'Importar extrato' }).click()
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Data;Descrição;Valor',
        `${today};Salário;1.000,00`,
        `${today};Valor adicionado na conta por cartão de crédito;60,00`,
      ].join('\n'),
      'utf-8',
    ),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await expect(
    dialog.getByLabel(/cartão de crédito fica fora dos totais/),
  ).toBeChecked()
  await dialog.getByRole('button', { name: 'Importar 2 lançamentos' }).click()
  await expect(dialog).toBeHidden()
  const income = page.locator('[data-slot=stat]', {
    hasText: 'Receitas do mês',
  })
  await expect(income).toContainText('1.000,00')
})

test('lançamentos antigos só saem das despesas depois da confirmação', async ({
  page,
}) => {
  await signUp(page, 'antigos')
  await page.goto('/movimentacoes')
  await addTransaction(page, 'Mercado Central', '150,00')
  await addTransaction(page, 'Aplicação RDB', '2000,00')
  await addTransaction(
    page,
    'Pix enviado - Ana Maria Teste - Banco X',
    '1000,00',
  )
  await expect(expenses(page)).toContainText('3.150,00')

  await page.getByRole('button', { name: 'Conferir' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pix enviado - Ana Maria Teste - Banco X').uncheck()
  await dialog.getByRole('button', { name: 'Tirar 1 dos totais' }).click()
  await expect(dialog).toBeHidden()
  await expect(expenses(page)).toContainText('1.150,00')
  // o que a pessoa recusou não volta a ser sugerido
  await page.reload()
  await expect(expenses(page)).toContainText('1.150,00')
  await expect(page.getByRole('button', { name: 'Conferir' })).toHaveCount(0)

  // dá para mudar de ideia editando o lançamento
  await page.getByText('Pix enviado - Ana Maria Teste - Banco X').click()
  await dialog.getByLabel(/Deixar fora das receitas e despesas/).click()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
  await expect(expenses(page)).toContainText('150,00')
  await expect(expenses(page)).not.toContainText('1.150,00')
})

test('rendimento de investimento não entra nas receitas da Home nem de Movimentações', async ({
  page,
}) => {
  await signUp(page, 'rendimento')
  await page.goto('/movimentacoes')
  await page.getByRole('button', { name: 'Importar extrato' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Data;Descrição;Valor',
        `${today};Salário;1.000,00`,
        `${today};RENDIMENTOS DE CLIENTES ABCD11;42,00`,
      ].join('\n'),
      'utf-8',
    ),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await dialog.getByRole('button', { name: 'Importar 2 lançamentos' }).click()
  await expect(dialog).toBeHidden()

  const income = page.locator('[data-slot=stat]', {
    hasText: 'Receitas do mês',
  })
  await expect(income).toContainText('1.000,00')
  // continua na lista, sem contar
  await expect(page.getByText('RENDIMENTOS DE CLIENTES ABCD11')).toBeVisible()
  await expect(page.getByText(/Fora dos totais/)).toHaveCount(1)

  await page.goto('/dashboard')
  await expect(income).toContainText('1.000,00')
  await expect(page.getByText(/Fora das receitas: R\$\s42,00/)).toBeVisible()
})
