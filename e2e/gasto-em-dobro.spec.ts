import { expect, test } from '@playwright/test'

/** O mesmo gasto não pode contar duas vezes: nem ao pagar a conta, nem ao importar o extrato. */

const now = new Date()
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const br = (d: Date) => iso(d).split('-').reverse().join('/')
const daysAgo = (n: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)

test('conta paga que já está nas movimentações não conta de novo', async ({
  page,
}) => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill('Teste Dobro')
  await page.getByLabel('E-mail').fill(`e2e+dobro.${Date.now()}@nummia.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByLabel('Confirmar senha').fill('Senha1234')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Pix enviado - Fulano de Tal')
  await dialog.getByLabel('Valor (R$)').fill('1.500,00')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()

  async function addBill(description: string, amount: string) {
    await page.goto('/contas?aba=a-pagar')
    await page.getByRole('button', { name: 'Novo vencimento' }).click()
    await dialog.getByLabel('Descrição').fill(description)
    await dialog.getByLabel('Valor (R$)').fill(amount)
    await dialog.getByLabel('Categoria').selectOption({ label: 'Moradia' })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()
    const row = page.getByRole('listitem').filter({ hasText: description })
    await row.getByRole('button', { name: 'Pagar' }).click()
  }

  await addBill('Aluguel', '1500')
  await expect(
    dialog.getByText('Este pagamento já está lançado?'),
  ).toBeVisible()
  // Só o valor bate: a pessoa precisa responder antes de confirmar.
  await expect(
    dialog.getByRole('button', { name: 'Confirmar pagamento' }),
  ).toBeDisabled()
  await dialog
    .getByRole('radio', { name: /Pix enviado - Fulano de Tal/ })
    .check()
  await expect(dialog.getByLabel('Pagar com')).toBeHidden()
  await dialog.getByRole('button', { name: 'Confirmar pagamento' }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/movimentacoes')
  await expect(page.getByText('Pix enviado - Fulano de Tal')).toHaveCount(1)
  await expect(page.getByText('Aluguel')).toHaveCount(0)

  // Sem nada parecido, paga como sempre; depois o banco traz com outro nome e outro dia.
  await addBill('Garagem', '210')
  await expect(dialog.getByText('já está lançado?')).toBeHidden()
  await dialog.getByLabel('Data').fill(iso(daysAgo(2)))
  await dialog.getByRole('button', { name: 'Confirmar pagamento' }).click()
  await expect(dialog).toBeHidden()

  const csv = [
    'Data,Valor,Identificador,Descrição',
    `${br(now)},-210.00,a,Pix enviado - Beltrano`,
    `${br(now)},-30.00,b,Mercado Livre`,
  ].join('\n')
  await page.goto('/movimentacoes')
  await page
    .getByRole('button', { name: /Importar/ })
    .first()
    .click()
  await dialog.getByLabel('Conta').selectOption({ label: 'Carteira' })
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await expect(dialog.getByText(/Pode ser “Garagem”/)).toBeVisible()
  await expect(
    dialog.getByLabel('Categoria de Mercado Livre').locator('option:checked'),
  ).toHaveText('Compras')
})
