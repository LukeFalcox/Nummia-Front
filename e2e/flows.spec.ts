import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Browser, BrowserContext, Page } from '@playwright/test'

/**
 * Fluxo principal contra o back-end de verdade:
 * cadastro → login → contas → lançamentos → limite do plano Grátis → assinatura (Asaas) → cancelamento.
 * Os testes rodam em série e compartilham o mesmo usuário.
 */
test.describe.configure({ mode: 'serial' })

const stamp = Date.now()
const user = {
  name: 'Teste E2E',
  email: `e2e+${stamp}@nummia.test`,
  password: 'Senha1234',
}
/** CPF válido gerado para testes. */
const CPF = '52998224725'

let context: BrowserContext
let page: Page

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext()
  page = await context.newPage()
})

test.afterAll(async () => {
  await context.close()
})

async function goTo(path: string, heading: string | RegExp) {
  await page.goto(path)
  await expect(
    page.getByRole('heading', { name: heading, level: 1 }),
  ).toBeVisible()
}

test('cadastro valida o formulário e cria a conta', async () => {
  await page.goto('/cadastro')
  await page.getByLabel('Nome').fill(user.name)
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha', { exact: true }).fill('curta')
  await page.getByLabel('Confirmar senha').fill('outra')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(
    page.getByText('Use de 8 a 72 caracteres, com letras e números.'),
  ).toBeVisible()
  await expect(page.getByText('As senhas não coincidem.')).toBeVisible()

  await page.getByLabel('Senha', { exact: true }).fill(user.password)
  await page.getByLabel('Confirmar senha').fill(user.password)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText('É preciso aceitar os termos')).toBeVisible()

  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  // conta nova vê uma pergunta só, sem precisar cadastrar uma conta antes
  await expect(page.getByText('Qual foi seu último gasto?')).toBeVisible()

  // e-mail repetido é recusado
  const other = await page.context().browser()!.newPage()
  await other.goto('/cadastro')
  await other.getByLabel('Nome').fill(user.name)
  await other.getByLabel('E-mail').fill(user.email)
  await other.getByLabel('Senha', { exact: true }).fill(user.password)
  await other.getByLabel('Confirmar senha').fill(user.password)
  await other.getByRole('checkbox').check()
  await other.getByRole('button', { name: 'Criar conta' }).click()
  await expect(
    other.getByText(/já (está )?cadastrado|já existe|em uso/i),
  ).toBeVisible()
  await other.close()
})

/** Cadastra outra pessoa, em um navegador limpo, e para no dashboard. */
async function signUp(browser: Browser, label: string) {
  const fresh = await browser.newContext()
  const tab = await fresh.newPage()
  await tab.goto('/cadastro')
  await tab.getByLabel('Nome').fill(`Teste ${label}`)
  await tab.getByLabel('E-mail').fill(`e2e+${label}${stamp}@nummia.test`)
  await tab.getByLabel('Senha', { exact: true }).fill(user.password)
  await tab.getByLabel('Confirmar senha').fill(user.password)
  await tab.getByRole('checkbox').check()
  await tab.getByRole('button', { name: 'Criar conta' }).click()
  await expect(tab.getByText('Qual foi seu último gasto?')).toBeVisible()
  return { fresh, tab }
}

test('primeiro gasto pelo painel cria a Carteira sozinho', async ({
  browser,
}) => {
  const { fresh, tab } = await signUp(browser, 'gasto')
  await tab.getByRole('button', { name: 'Lançar gasto' }).click()
  await expect(tab.getByText('Informe um valor maior que zero.')).toBeVisible()

  await tab.getByLabel('Quanto foi? (R$)').fill('42,50')
  await tab.getByLabel('Com o quê?').fill('Padaria E2E')
  await tab.getByRole('button', { name: 'Lançar gasto' }).click()
  await expect(tab.getByText('gasto lançado na conta “Carteira”')).toBeVisible()
  await expect(tab.getByText('2 de 4 concluídos')).toBeVisible()
  await expect(tab.getByText('Padaria E2E')).toBeVisible()
  await fresh.close()
})

test('"Nova movimentação" funciona sem nenhuma conta cadastrada', async ({
  browser,
}) => {
  const { fresh, tab } = await signUp(browser, 'nova')
  await tab.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = tab.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Ônibus E2E')
  await dialog.getByLabel('Valor (R$)').fill('5,00')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
  await expect(tab.getByText('Ônibus E2E')).toBeVisible()
  await fresh.close()
})

test('quem prefere começa importando o extrato, sem cadastrar conta', async ({
  browser,
}) => {
  const { fresh, tab } = await signUp(browser, 'extrato')
  await tab.getByRole('button', { name: /importar o extrato/ }).click()
  const dialog = tab.getByRole('dialog')
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Data;Descrição;Valor\n01/12/2026;Farmácia E2E;-30,00\n',
      'utf-8',
    ),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await dialog
    .getByLabel('Categoria de Farmácia E2E')
    .selectOption({ label: 'Saúde' })
  await dialog.getByRole('button', { name: 'Importar 1 lançamento' }).click()
  await expect(dialog).toBeHidden()
  await expect(tab.getByText('1 lançamento importado')).toBeVisible()
  await fresh.close()
})

/**
 * Simula o botão Compartilhar do Android: o Chrome envia o arquivo num POST
 * para a action do share_target, que o service worker atende.
 */
async function shareStatement(tab: Page, name: string, content: string) {
  await tab.evaluate(async () => {
    // o `vite dev` não registra o service worker sozinho
    await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, {
          once: true,
        }),
      )
  })
  await tab.evaluate(
    ([fileName, text]) => {
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = '/receber-extrato'
      form.enctype = 'multipart/form-data'
      const input = document.createElement('input')
      input.type = 'file'
      input.name = 'extrato'
      const files = new DataTransfer()
      files.items.add(new File([text], fileName))
      input.files = files.files
      form.append(input)
      document.body.append(form)
      form.submit()
    },
    [name, content],
  )
}

test('extrato enviado pelo botão Compartilhar abre a importação', async ({
  browser,
}) => {
  const { fresh, tab } = await signUp(browser, 'compartilhar')
  const ofx = `OFXHEADER:100
<OFX><BANKTRANLIST>
<STMTTRN><DTPOSTED>20261203120000<TRNAMT>-18.90<MEMO>Padaria Compartilhada</STMTTRN>
</BANKTRANLIST></OFX>`

  await shareStatement(tab, 'extrato março.ofx', ofx)
  await expect(tab).toHaveURL(/\/movimentacoes$/)
  const dialog = tab.getByRole('dialog')
  await expect(dialog.getByText('extrato março.ofx')).toBeVisible()
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  await expect(dialog.getByText('Padaria Compartilhada')).toBeVisible()

  // o arquivo é apagado do aparelho: recarregar não abre a importação de novo
  await tab.reload()
  await expect(
    tab.getByRole('heading', { name: 'Movimentações', level: 1 }),
  ).toBeVisible()
  expect(
    await tab.evaluate(() => caches.has('nummia-extrato-compartilhado')),
  ).toBe(false)
  await expect(tab.getByRole('dialog')).toBeHidden()

  // sem login: entra e continua a importação
  await tab.getByRole('button', { name: 'Menu da conta' }).click()
  await tab.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(tab).toHaveURL(/\/login/)
  await shareStatement(tab, 'depois-do-login.ofx', ofx)
  await expect(tab).toHaveURL(/\/login/)
  await tab.getByLabel('E-mail').fill(`e2e+compartilhar${stamp}@nummia.test`)
  await tab.getByLabel('Senha', { exact: true }).fill(user.password)
  await tab.getByRole('button', { name: 'Entrar' }).click()
  await expect(dialog.getByText('depois-do-login.ofx')).toBeVisible()
  await fresh.close()
})

test('sair e entrar de novo, recusando senha errada', async () => {
  await page.getByRole('button', { name: 'Menu da conta' }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/login/)

  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha', { exact: true }).fill('SenhaErrada1')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText(/inválid|incorret/i)).toBeVisible()

  await page.getByLabel('Senha', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  // a sessão sobrevive a um recarregamento da página
  await page.reload()
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('duas abas com o acesso vencido renovam sem derrubar a sessão', async () => {
  const second = await page.context().newPage()
  await page.evaluate(() =>
    localStorage.setItem('nummia.accessToken', 'vencido'),
  )
  await Promise.all([page.goto('/contas'), second.goto('/dashboard')])
  for (const tab of [page, second])
    await expect(tab.getByRole('heading', { level: 1 })).toHaveText(
      /Financeiro|Olá/,
    )
  await second.reload()
  await expect(second).toHaveURL(/\/dashboard$/)
  await second.close()
})

async function createAccount(name: string, balance: string) {
  await page
    .getByRole('button', { name: /Nova conta/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill(name)
  await dialog.getByLabel('Saldo inicial (R$)').fill(balance)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
}

test('contas: cria duas e bate no limite do plano Grátis na terceira', async () => {
  await goTo('/contas', 'Financeiro')
  await createAccount('Carteira', '1000')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('Carteira', { exact: true })).toBeVisible()
  await createAccount('Banco', '500,50')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('Banco', { exact: true })).toBeVisible()

  await createAccount('Poupança', '0')
  // o formulário fecha e abre a oferta do Premium
  const offer = page.getByRole('dialog')
  await expect(
    offer.getByText('Você chegou ao limite de contas do plano Grátis'),
  ).toBeVisible()
  await expect(
    offer.getByRole('link', { name: 'Ver o Premium' }),
  ).toHaveAttribute('href', '/planos')
  await offer.getByRole('button', { name: 'Agora não' }).click()
  await expect(offer).toBeHidden()
  await expect(page.getByText('Poupança', { exact: true })).toBeHidden()
})

async function newTransaction(opts: {
  type?: 'Despesa' | 'Receita' | 'Transferência'
  description: string
  amount: string
  account?: string
  destination?: string
}) {
  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  if (opts.type) await dialog.getByRole('tab', { name: opts.type }).click()
  await dialog.getByLabel('Descrição').fill(opts.description)
  await dialog.getByLabel('Valor (R$)').fill(opts.amount)
  if (opts.account)
    await dialog
      .getByLabel(/^Conta( de origem)?$/)
      .selectOption({ label: opts.account })
  if (opts.destination)
    await dialog
      .getByLabel('Conta de destino')
      .selectOption({ label: opts.destination })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
}

test('lançamentos: receita, despesa, transferência, edição e exclusão', async () => {
  await goTo('/movimentacoes', 'Movimentações')
  await newTransaction({
    type: 'Receita',
    description: 'Salário E2E',
    amount: '3.000', // ponto de milhar: R$ 3.000,00, não R$ 3,00
    account: 'Carteira',
  })
  await newTransaction({
    description: 'Supermercado E2E',
    amount: '150,75',
    account: 'Carteira',
  })
  await newTransaction({
    type: 'Transferência',
    description: 'Reserva E2E',
    amount: '200',
    account: 'Carteira',
    destination: 'Banco',
  })
  await expect(page.getByText('Salário E2E')).toBeVisible()
  await expect(page.getByText(/3\.000,00/).first()).toBeVisible()
  await expect(page.getByText('Supermercado E2E')).toBeVisible()
  await expect(page.getByText('Reserva E2E')).toBeVisible()

  // edição
  await page.getByRole('button', { name: 'Ações de Supermercado E2E' }).click()
  await page.getByRole('menuitem', { name: /Editar/ }).click()
  await page.getByRole('dialog').getByLabel('Valor (R$)').fill('99,90')
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText(/99,90/).first()).toBeVisible()

  // busca
  await page.getByPlaceholder('Buscar descrição…').fill('Salário')
  await expect(page.getByText('Supermercado E2E')).toBeHidden()
  await expect(page.getByText('Salário E2E')).toBeVisible()
  await page.getByPlaceholder('Buscar descrição…').fill('')

  // exclusão
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Excluir "Reserva E2E"?')
    void d.accept()
  })
  await page.getByRole('button', { name: 'Ações de Reserva E2E' }).click()
  await page.getByRole('menuitem', { name: /Excluir/ }).click()
  await expect(page.getByText('Reserva E2E')).toBeHidden()

  // saldos: Carteira 1000 + 3000 - 99,90 = 3900,10; Banco 500,50
  await goTo('/contas', 'Financeiro')
  await expect(page.getByText(/3\.900,10/).first()).toBeVisible()
  await expect(page.getByText(/500,50/).first()).toBeVisible()

  // dashboard mostra o mês
  await goTo('/dashboard', /Olá|Dashboard|Visão geral/)
  await expect(page.getByText(/3\.000,00/).first()).toBeVisible()
})

test('relatórios: mostra o mês, baixa o PDF e o link do e-mail resiste ao login', async ({
  browser,
}) => {
  await goTo('/relatorios', 'Relatórios')
  await expect(page.getByText(/3\.000,00/).first()).toBeVisible()
  await expect(page.getByText('Para onde foi o dinheiro')).toBeVisible()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar PDF' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(
    /^nummia-relatorio-\d{4}-\d{2}\.pdf$/,
  )
  const pdf = readFileSync(await file.path())
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')

  // site publicado de novo com a página aberta: o arquivo do PDF vira HTML, a página
  // recarrega e o download continua sozinho
  await page.reload()
  await page.route(
    /report-pdf/,
    (route) => route.fulfill({ contentType: 'text/html', body: '<html>' }),
    { times: 1 },
  )
  await expect(page.getByText('Para onde foi o dinheiro')).toBeVisible()
  const resumed = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar PDF' }).click()
  expect((await resumed).suggestedFilename()).toMatch(/\.pdf$/)

  // link do resumo mensal aberto sem login: entra e cai no mês certo
  const fresh = await browser.newContext()
  const tab = await fresh.newPage()
  await tab.goto('/relatorios?mes=2026-01&utm_source=email')
  await expect(tab).toHaveURL(/\/login/)
  await tab.getByLabel('E-mail').fill(user.email)
  await tab.getByLabel('Senha', { exact: true }).fill(user.password)
  await tab.getByRole('button', { name: 'Entrar' }).click()
  await expect(tab).toHaveURL(/\/relatorios\?mes=2026-01$/)
  await expect(tab.getByText('Nada lançado em janeiro de 2026')).toBeVisible()
  await fresh.close()
})

test('importar extrato: revisa, importa e bate no limite do plano Grátis', async () => {
  const today = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date())
  const csv = [
    'Data;Descrição;Valor',
    `${today};Uber *Trip E2E;-23,40`,
    `${today};Netflix E2E;-55,90`,
    ';SALDO DO DIA;1.000,00',
  ].join('\n')
  const upload = async () => {
    await page.getByRole('button', { name: 'Importar extrato' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Conta').selectOption({ label: 'Carteira' })
    await dialog.getByLabel('Arquivo do extrato').setInputFiles({
      name: 'extrato.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf-8'),
    })
    await dialog.getByRole('button', { name: 'Ler extrato' }).click()
  }

  await goTo('/movimentacoes', 'Movimentações')
  await upload()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('2 lançamentos no arquivo')).toBeVisible()
  await expect(
    dialog.getByLabel('Categoria de Uber *Trip E2E').locator('option:checked'),
  ).toHaveText('Transporte')
  await expect(
    dialog.getByLabel('Categoria de Netflix E2E').locator('option:checked'),
  ).toHaveText('Assinaturas')
  await dialog.getByRole('button', { name: 'Importar 2 lançamentos' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('2 lançamentos importados')).toBeVisible()
  await expect(page.getByText('Uber *Trip E2E')).toBeVisible()
  await expect(page.getByText('Netflix E2E')).toBeVisible()

  // o back dos testes usa FREE_MAX_IMPORTS=1: a segunda abre a oferta do Premium
  await upload()
  const offer = page.getByRole('dialog')
  await expect(
    offer.getByText('Você já usou as importações de extrato do mês'),
  ).toBeVisible()
  await offer.getByRole('button', { name: 'Agora não' }).click()
  await expect(offer).toBeHidden()
})

test('primeiros passos mostram o progresso e podem ser dispensados', async () => {
  await goTo('/dashboard', /Olá/)
  // conta e movimentação já feitas nos testes anteriores
  await expect(
    page.getByText('2 de 4 concluídos', { exact: false }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Dispensar primeiros passos' }).click()
  await expect(page.getByText('Primeiros passos')).toBeHidden()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: /Olá/, level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Primeiros passos')).toBeHidden()
})

test('recorrente mostra o próximo lançamento e a planilha traz as movimentações', async () => {
  await goTo('/movimentacoes', 'Movimentações')
  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Academia E2E')
  await dialog.getByLabel('Valor (R$)').fill('99,90')
  await dialog
    .getByLabel('Conta', { exact: true })
    .selectOption({ label: 'Carteira' })
  await dialog.getByLabel(/Movimentação recorrente/).click()
  await expect(
    dialog.getByText('O Nummia lança sozinho todo mês, no mesmo dia.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()

  await page.getByText('Academia E2E').click()
  await expect(
    page.getByRole('dialog').getByText(/Próximo lançamento automático em/),
  ).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancelar' })
    .click()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar planilha' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(
    /^nummia-movimentacoes-\d{4}-\d{2}\.xlsx$/,
  )
  const file = (await import('node:fs')).readFileSync(await download.path())
  // .xlsx é um zip: começa com "PK". O conteúdo é conferido nos testes do back.
  expect(file.subarray(0, 2).toString()).toBe('PK')
  expect(file.length).toBeGreaterThan(2000)
})

test('assinatura: checkout no Asaas, pagamento e liberação do Premium', async () => {
  await goTo('/planos', 'Planos')
  await expect(page.getByText('Seu plano:')).toBeVisible()
  await expect(page.getByText('Grátis').first()).toBeVisible()

  await page.getByRole('radio', { name: 'Mensal' }).click()
  await page.getByRole('button', { name: 'Assinar o Premium' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('CPF ou CNPJ').fill('11111111111')
  await dialog
    .getByRole('button', { name: 'Continuar para o pagamento' })
    .click()
  await expect(dialog.getByText('CPF ou CNPJ inválido.')).toBeVisible()

  await dialog.getByLabel('CPF ou CNPJ').fill(CPF)
  await expect(dialog.getByLabel('CPF ou CNPJ')).toHaveValue('529.982.247-25')
  const popup = page.waitForEvent('popup')
  await dialog
    .getByRole('button', { name: 'Continuar para o pagamento' })
    .click()
  await expect(dialog.getByText('Fatura criada')).toBeVisible()
  const invoiceLink = dialog.getByRole('link', {
    name: /Abrir página de pagamento/,
  })
  const invoiceUrl = await invoiceLink.getAttribute('href')
  expect(invoiceUrl).toMatch(/^http:\/\/localhost:4010\/i\/pay_/)
  // a página de pagamento abre numa aba nova, mesmo depois da espera pela API
  const opened = await popup
  await expect(opened).toHaveURL(invoiceUrl!)
  await opened.close()
  await dialog
    .getByRole('button', { name: 'Fechar', exact: true })
    .first()
    .click()

  // enquanto não paga: pendente, com link da fatura
  await expect(page.getByText(/aguardando|pendente/i).first()).toBeVisible()

  // paga na fatura do Asaas (simulador), que dispara o webhook para o back-end
  const invoice = await context.newPage()
  await invoice.goto(invoiceUrl!)
  await invoice.getByRole('button', { name: 'Pagar' }).click()
  await expect(invoice.getByTestId('webhook')).toHaveText('webhook 200')
  await invoice.close()

  await page.reload()
  await expect(page.getByText(/Premium mensal pago até/)).toBeVisible()

  // com o Premium, a terceira conta passa
  await goTo('/contas', 'Financeiro')
  await createAccount('Poupança', '0')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('Poupança', { exact: true })).toBeVisible()
})

test('assinatura: cancelamento mantém o Premium até o fim do período', async () => {
  await goTo('/planos', 'Planos')
  await page.getByRole('button', { name: /Cancelar assinatura/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancelar assinatura' })
    .click()
  await expect(
    page.getByText(/Assinatura cancelada\. O Premium continua até/),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Reativar a assinatura' }),
  ).toBeVisible()
})

test('cartão: compra parcelada aparece nas próximas faturas e sai inteira', async () => {
  // o Premium segue ativo até o fim do período, então dá para criar a terceira conta
  await goTo('/contas', 'Financeiro')
  await page.getByRole('button', { name: 'Nova conta' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nome').fill('Cartão E2E')
  await form.getByLabel('Tipo').selectOption({ label: 'Cartão de crédito' })
  await form.getByLabel('Limite (R$)').fill('5000')
  await form.getByLabel('Dia do fechamento').fill('3')
  await form.getByLabel('Dia do vencimento').fill('10')
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(form).toBeHidden()

  await goTo('/movimentacoes', 'Movimentações')
  await page.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Notebook E2E')
  await dialog
    .getByLabel('Conta', { exact: true })
    .selectOption({ label: 'Cartão E2E' })
  await dialog.getByLabel('Parcelas').selectOption({ label: '10x' })
  await dialog.getByRole('radio', { name: 'Valor da parcela' }).click()
  await dialog.getByLabel('Valor da parcela (R$)').fill('120')
  await expect(dialog.getByText(/10x de R\$\s?120,00/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Notebook E2E (1/10)')).toBeVisible()

  await goTo('/contas', 'Financeiro')
  await page.getByRole('button', { name: 'Faturas e parcelas' }).click()
  const invoices = page.getByRole('dialog')
  await expect(invoices.getByRole('tab')).toHaveCount(12)
  await expect(invoices.getByText('Notebook E2E (1/10)')).toBeVisible()
  // parcelas já lançadas nas próximas faturas: 9 x 120
  await expect(invoices.getByText(/R\$\s?1\.080,00/)).toBeVisible()
  await invoices.getByRole('tab').nth(2).click()
  await expect(invoices.getByText('Notebook E2E (3/10)')).toBeVisible()
  await page.keyboard.press('Escape')

  await goTo('/movimentacoes', 'Movimentações')
  await page
    .getByRole('button', { name: 'Ações de Notebook E2E (1/10)' })
    .click()
  await page.getByRole('menuitem', { name: 'Excluir' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'A compra inteira (10 parcelas)' })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('Notebook E2E (1/10)')).toBeHidden()
})

test('importar fatura: o pagamento vira transferência e o cartão separa a fechada', async () => {
  const day = (offset: number) => {
    const d = new Date(Date.now() + offset * 86_400_000)
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
    }).format(d)
  }
  // 40 dias atrás está sempre em uma fatura já fechada
  const csv = [
    'date,title,amount',
    `${day(-40)},Loja antiga E2E,500.00`,
    `${day(0)},Loja nova E2E,80.00`,
    `${day(0)},Pagamento recebido,-200.00`,
  ].join('\n')

  await goTo('/movimentacoes', 'Movimentações')
  await page.getByRole('button', { name: 'Importar extrato' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta').selectOption({ label: 'Cartão E2E' })
  await dialog.getByLabel('Arquivo do extrato').setInputFiles({
    name: 'fatura.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf-8'),
  })
  await dialog.getByRole('button', { name: 'Ler extrato' }).click()

  // duas contas podem ter pago: precisa escolher
  await expect(
    dialog.getByText('Pagamento de fatura', { exact: true }),
  ).toBeVisible()
  const confirm = dialog.getByRole('button', { name: 'Importar 3 lançamentos' })
  await expect(confirm).toBeDisabled()
  await dialog
    .getByLabel('Categoria de Pagamento recebido')
    .selectOption({ label: 'De Banco' })
  await confirm.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('3 lançamentos importados')).toBeVisible()

  // 500 da fechada - 200 pagos; 80 na aberta
  await goTo('/contas', 'Financeiro')
  await expect(page.getByText('Fatura fechada a pagar')).toBeVisible()
  await expect(page.getByText(/R\$\s?300,00/).first()).toBeVisible()
  await expect(page.getByText(/R\$\s?80,00/).first()).toBeVisible()
  await expect(page.getByText(/Limite livre: R\$\s?4\.620,00/)).toBeVisible()
})

test('contas a pagar: cadastra, paga e agenda a do próximo mês', async () => {
  // O endereço antigo, usado pelas notificações, abre a subaba.
  await page.goto('/contas-a-pagar')
  await expect(page).toHaveURL(/\/contas\?aba=a-pagar$/)
  await goTo('/contas?aba=a-pagar', 'Financeiro')
  await page.getByRole('button', { name: 'Novo vencimento' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Descrição').fill('Internet E2E')
  await form.getByLabel('Valor (R$)').fill('99,90')
  await form.getByLabel('Categoria').selectOption({ label: 'Moradia' })
  await form.getByRole('switch').click()
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(form).toBeHidden()

  const row = page.getByRole('listitem').filter({ hasText: 'Internet E2E' })
  await expect(row.getByText('Pendente')).toBeVisible()
  await row.getByRole('button', { name: 'Pagar' }).click()
  const pay = page.getByRole('dialog')
  // O supermercado lançado antes tem o mesmo valor: a tela pergunta se é ele.
  await pay.getByRole('radio', { name: 'Não, lançar agora' }).check()
  await pay.getByLabel('Pagar com').selectOption({ label: 'Carteira' })
  await pay.getByRole('button', { name: 'Confirmar pagamento' }).click()
  await expect(pay).toBeHidden()
  await expect(row.getByText('Paga', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Internet E2E' })
      .getByText('Pendente'),
  ).toBeVisible()

  await page.getByRole('tab', { name: 'Calendário' }).click()
  await expect(page.getByRole('button', { name: /Internet E2E/ })).toBeVisible()
})

test('metas: aporte automático mostra o valor e o próximo dia', async () => {
  await goTo('/metas', 'Metas financeiras')
  await page.getByRole('button', { name: 'Nova meta' }).first().click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nome da meta').fill('Reserva E2E')
  await form.getByLabel('Valor alvo (R$)').fill('6000')
  await form.getByRole('switch', { name: 'Aporte automático' }).click()
  await form.getByLabel('Guardar (R$)').fill('200')
  await form.getByLabel('Todo dia').fill('5')
  await form.getByRole('button', { name: 'Criar meta' }).click()
  await expect(form).toBeHidden()
  await expect(
    page.getByText(/Aporte automático de R\$\s?200,00 todo dia 5\. Próximo em/),
  ).toBeVisible()
})

test('metas: acompanhar os investimentos com alvo de renda passiva', async () => {
  await goTo('/investimentos', 'Investimentos')
  await page
    .getByRole('button', { name: 'Lançar investimento' })
    .first()
    .click()
  const investment = page.getByRole('dialog')
  await investment.getByLabel('Nome').fill('CDB da meta E2E')
  await investment.getByLabel('Saldo atual (R$)').fill('30000')
  await investment.getByRole('button', { name: 'Lançar' }).click()
  await expect(investment).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Importar Movimentação' }),
  ).toBeVisible()

  await goTo('/metas', 'Metas financeiras')
  await page.getByRole('button', { name: 'Nova meta' }).first().click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Nome da meta').fill('Renda passiva E2E')
  await form.getByLabel('Valor alvo (R$)').fill('300000')
  await form
    .getByRole('switch', { name: 'Acompanhar meus investimentos' })
    .click()
  await form.getByLabel(/Renda passiva por mês/).fill('3000')
  await form.getByRole('button', { name: 'Criar meta' }).click()
  await expect(form).toBeHidden()
  await expect(page.getByText(/pedem 1% ao mês/)).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Ver investimentos' }),
  ).toBeVisible()

  // simulador: rende 1% ao mês, então as duas partes da meta chegam juntas
  await page.getByRole('button', { name: 'Simular Renda passiva E2E' }).click()
  const simulator = page.getByRole('dialog')
  await expect(
    simulator.getByText('Informe quanto você investe por mês'),
  ).toBeVisible()
  await simulator.getByLabel(/Investir por mês/).fill('3000')
  await simulator.getByLabel(/Proventos por mês/).fill('1')
  await expect(
    simulator.getByText('5 anos e 1 mês', { exact: true }),
  ).toHaveCount(2)
  await expect(simulator.getByLabel(/nascimento/)).toHaveCount(0)
})

test('investimentos: o link do lembrete por e-mail já abre a importação', async () => {
  await page.goto('/investimentos?importar=b3&utm_source=email')
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: /B3/ }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/investimentos$/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('conta família: convite por link, quem lança aparece e a pessoa sai', async ({
  browser,
}) => {
  // o dono (Premium até o fim do período) convida pelo e-mail da segunda pessoa
  const partner = {
    name: 'Parceira E2E',
    email: `e2e+parceira${stamp}@nummia.test`,
    password: 'Senha1234',
  }
  await goTo('/configuracoes', 'Configurações e perfil')
  await page.getByLabel('Convidar por e-mail').fill(partner.email)
  await page.getByRole('button', { name: 'Convidar' }).click()
  const link = await page.getByLabel('Link do convite').inputValue()
  expect(link).toContain('/convite/')
  await expect(page.getByText(partner.email).first()).toBeVisible()

  // a segunda pessoa abre o link sem conta: vai para o cadastro e volta ao convite
  const other = await browser.newContext()
  const p2 = await other.newPage()
  await p2.goto(new URL(link).pathname)
  await expect(p2).toHaveURL(/\/cadastro$/)
  await expect(
    p2.getByText('Você recebeu um convite para a conta família.'),
  ).toBeVisible()
  await p2.getByLabel('Nome').fill(partner.name)
  await p2.getByLabel('E-mail').fill(partner.email)
  await p2.getByLabel('Senha', { exact: true }).fill(partner.password)
  await p2.getByLabel('Confirmar senha').fill(partner.password)
  await p2.getByRole('checkbox').check()
  await p2.getByRole('button', { name: 'Criar conta' }).click()
  await expect(p2.getByText(/convidou você para a conta família/)).toBeVisible()
  await p2.getByRole('button', { name: 'Aceitar convite' }).click()
  await expect(p2).toHaveURL(/\/dashboard$/)

  // ela vê as contas do dono e lança uma despesa
  await p2.goto('/movimentacoes')
  await p2.getByRole('button', { name: 'Nova movimentação' }).click()
  const dialog = p2.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Feira E2E')
  await dialog.getByLabel('Valor (R$)').fill('80')
  await dialog
    .getByLabel('Conta', { exact: true })
    .selectOption({ label: 'Carteira' })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toBeHidden()

  // o dono vê de quem é o lançamento e separa os gastos de cada um
  await goTo('/movimentacoes', 'Movimentações')
  await expect(page.getByText(/^Parceira · /)).toBeVisible()
  await page.getByRole('tab', { name: 'Só eu' }).click()
  await expect(page.getByText('Feira E2E')).toBeHidden()
  await page.getByRole('tab', { name: 'Parceira' }).click()
  await expect(page.getByText('Feira E2E')).toBeVisible()
  await expect(page.getByText('1 movimentação')).toBeVisible()

  // a escolha vale também no relatório, na tela e no PDF
  await goTo('/relatorios', 'Relatórios')
  await expect(page.getByRole('tab', { name: 'Parceira' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByText('R$ 80,00').first()).toBeVisible()
  const pdf = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar PDF' }).click()
  expect(readFileSync(await (await pdf).path(), 'latin1')).toContain('%PDF')

  // contas a pagar: a da casa aparece só no filtro da casa
  await goTo('/contas?aba=a-pagar', 'Financeiro')
  await page.getByRole('button', { name: 'Novo vencimento' }).click()
  const billForm = page.getByRole('dialog')
  await billForm.getByLabel('Descrição').fill('Aluguel E2E')
  await billForm.getByLabel('Valor (R$)').fill('900')
  await billForm.getByLabel('De quem é').selectOption('SHARED')
  await billForm.getByRole('button', { name: 'Salvar' }).click()
  await expect(billForm).toBeHidden()
  await expect(page.getByText('Aluguel E2E')).toBeHidden()
  await page.getByRole('tab', { name: 'Da casa' }).click()
  await expect(page.getByText('Aluguel E2E')).toBeVisible()

  // cartões: o cartão passa a ser da outra pessoa
  await page.getByRole('tab', { name: 'Todos' }).click()
  await goTo('/contas', 'Financeiro')
  await page.getByRole('button', { name: 'Ações de Carteira' }).click()
  await page.getByRole('menuitem', { name: 'Editar' }).click()
  await page
    .getByRole('dialog')
    .getByLabel('De quem é')
    .selectOption({ label: 'Parceira' })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await page.getByRole('tab', { name: 'Parceira' }).click()
  await expect(page.getByText('Carteira', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Só eu' }).click()
  await expect(page.getByText('Carteira', { exact: true })).toBeHidden()

  // ela sai e volta a ver só os próprios dados
  await p2.goto('/configuracoes')
  p2.once('dialog', (d) => void d.accept())
  await p2.getByRole('button', { name: 'Sair da conta família' }).click()

  // no Grátis ela convida 1 pessoa; sem vaga, aparece a oferta do Premium
  await p2
    .getByLabel('Convidar por e-mail')
    .fill(`e2e+convidada${stamp}@nummia.test`)
  await p2.getByRole('button', { name: 'Convidar' }).click()
  await expect(p2.getByLabel('Link do convite')).toHaveValue(/\/convite\//)
  await expect(
    p2.getByText('No Grátis cabem 2 pessoas. No Premium, até 4.'),
  ).toBeVisible()
  await expect(p2.getByLabel('Convidar por e-mail')).toBeHidden()
  await other.close()
})
