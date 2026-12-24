import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Raio-X do extrato: análise sem conta, no navegador, e depois salva no cadastro. */

const stamp = Date.now()

const CSV = `Data;Histórico;Valor
03/10/2026;Salário Empresa;4.800,00
05/10/2026;NETFLIX.COM;-44,90
06/10/2026;Academia Corpo Ativo;-119,90
08/10/2026;IFD*IFOOD;-54,80
09/10/2026;Mercado Livre;-89,90
10/10/2026;IFD*IFOOD;-72,30
12/10/2026;Aplicação RDB;-500,00
15/10/2026;Pagamento de fatura cartão;-1.200,00
07/10/2026;Supermercado Preço Bom;-210,00
05/11/2026;NETFLIX.COM;-44,90
06/11/2026;Academia Corpo Ativo;-119,90
07/11/2026;Supermercado Preço Bom;-215,00
07/11/2026;Pix enviado Maria;-200,00
09/11/2026;IFD*IFOOD;-60,00
;Saldo final;3.000,00
`

async function choose(page: Page, name: string, content: string | Buffer) {
  await page.getByLabel('Extrato do banco').setInputFiles({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(content as string),
  })
}

function panel(page: Page, title: string) {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole('heading', { name: title }) })
}

test('analisa o extrato na página inicial sem enviar o arquivo', async ({
  page,
}) => {
  const posts: Array<string> = []
  page.on('request', (r) => {
    // /__tsd/ é o devtools do `vite dev`, que não existe no site publicado
    if (r.method() !== 'GET' && !r.url().includes('/__tsd/'))
      posts.push(r.url())
  })
  await page.goto('/')
  await choose(page, 'extrato.csv', CSV)
  await expect(page).toHaveURL(/\/raio-x$/)
  await expect(
    page.getByRole('heading', { name: 'Seu Raio-X está pronto' }),
  ).toBeVisible()

  // aplicação e pagamento de fatura ficam fora dos gastos
  await expect(page.getByText('R$ 1.231,60', { exact: true })).toBeVisible()
  await expect(
    page.getByText('R$ 1.200,00 em pagamento de fatura'),
  ).toBeVisible()

  const recurring = panel(page, 'Assinaturas e cobranças que se repetem')
  await expect(recurring.getByText('Netflix')).toBeVisible()
  await expect(recurring.getByText('Academia Corpo Ativo')).toBeVisible()
  await expect(recurring.getByRole('listitem')).toHaveCount(2)
  await expect(recurring.getByText('R$ 164,80')).toBeVisible()

  await expect(
    panel(page, 'Pequenos gastos somados').getByText('Delivery'),
  ).toBeVisible()
  await expect(
    panel(page, 'Para onde foi o dinheiro')
      .getByRole('listitem')
      .filter({ hasText: 'Compras' }),
  ).toContainText('R$ 89,90')
  expect(posts).toEqual([])
})

test('gera a imagem para compartilhar', async ({ page }) => {
  await page.goto('/raio-x?exemplo=true')
  await expect(page.getByText('lançamentos inventados')).toBeVisible()
  // o posto e o mercado de todo mês são o normal; o restaurante, não
  const outliers = panel(page, 'Fora do padrão')
  await expect(outliers.getByRole('listitem')).toHaveCount(1)
  await expect(outliers.getByText('Restaurante Mar Azul')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Imagem para compartilhar' }).click()
  const png = readFileSync(await (await download).path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
})

test('lê fatura do Nubank e OFX em Windows-1252', async ({ page }) => {
  await page.goto('/raio-x')
  await choose(
    page,
    'fatura.csv',
    'date,title,amount\n2026-11-02,Uber *Trip,25.50\n2026-11-03,Loja Azul - Parcela 3/10,100.00\n2026-11-05,Pagamento recebido,-900.00\n',
  )
  await expect(page.getByText('R$ 125,50', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Analisar outro extrato' }).click()
  await choose(
    page,
    'extrato.ofx',
    Buffer.from(
      'OFXHEADER:100\n<OFX><BANKTRANLIST>\n<STMTTRN><DTPOSTED>20261103120000<TRNAMT>-18.90<MEMO>Farmácia São João</STMTTRN>\n</BANKTRANLIST></OFX>',
      'latin1',
    ),
  )
  await expect(page.getByText('Farmácia São João')).toBeVisible()
})

test('explica quando o arquivo não serve', async ({ page }) => {
  await page.goto('/raio-x')
  await choose(page, 'extrato.pdf', '%PDF-1.7')
  await expect(page.getByText('Este arquivo é um PDF')).toBeVisible()
  await choose(page, 'notas.csv', 'a,b\n1,2\n')
  await expect(page.getByText('Não reconhecemos as colunas')).toBeVisible()
})

for (const [label, file, content, account] of [
  ['conta', 'extrato.csv', CSV, 'Conta bancária'],
  [
    'fatura',
    'fatura.csv',
    'date,title,amount\n2026-11-02,Uber *Trip,25.50\n2026-11-05,Pagamento recebido,-900.00\n',
    'Cartão de crédito',
  ],
] as const) {
  test(`salva o extrato na conta nova (${label})`, async ({ page }) => {
    await page.goto('/raio-x')
    await choose(page, file, content)
    await page
      .getByRole('button', { name: 'Salvar em uma conta grátis' })
      .click()
    await expect(page).toHaveURL(/\/cadastro$/)
    await expect(page.getByText('O extrato do Raio-X entra')).toBeVisible()

    await page.getByLabel('Nome').fill('Teste Raio-X')
    await page
      .getByLabel('E-mail')
      .fill(`e2e+raiox${label}${stamp}@nummia.test`)
    await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
    await page.getByLabel('Confirmar senha').fill('Senha1234')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Criar conta' }).click()

    await expect(page).toHaveURL(/\/dashboard\?mes=2026-11/)
    await expect(
      page.getByText(
        label === 'conta'
          ? 'Extrato salvo: 14 lançamentos entraram'
          : 'Extrato salvo: 1 lançamento entrou',
      ),
    ).toBeVisible()
    await expect(
      page.getByText(label === 'conta' ? 'NETFLIX.COM' : 'Uber *Trip'),
    ).toBeVisible()
    await page.goto('/contas')
    await expect(page.getByText(account).first()).toBeVisible()
    // o arquivo não fica no aparelho depois de salvo
    expect(
      await page.evaluate(() => caches.has('nummia-extrato-compartilhado')),
    ).toBe(false)
  })
}
