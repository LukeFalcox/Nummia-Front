// Simulador mínimo da API v3 do Asaas para os testes de ponta a ponta.
// Responde às chamadas que o Nummia-Back faz (clientes, assinaturas, cobranças) e
// tem uma página de fatura com o botão "Pagar", que confirma a cobrança e envia o
// webhook PAYMENT_CONFIRMED para o back-end, como o sandbox do Asaas faz.
//
// Uso: node e2e/support/asaas-stub.mjs
// Variáveis: ASAAS_STUB_PORT (4010), BACKEND_URL (http://localhost:8080),
//            ASAAS_WEBHOOK_TOKEN (e2e-webhook-token), ASAAS_API_KEY (e2e-asaas-key)
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

const port = Number(process.env.ASAAS_STUB_PORT ?? 4010)
const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:8080'
const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN ?? 'e2e-webhook-token'
const apiKey = process.env.ASAAS_API_KEY ?? 'e2e-asaas-key'

const customers = new Map()
const subscriptions = new Map()
const payments = new Map()
const calls = []

const today = () => new Date().toISOString().slice(0, 10)
const id = (prefix) => `${prefix}_${randomUUID().slice(0, 12)}`

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type })
  res.end(type === 'application/json' ? JSON.stringify(body) : body)
}

async function readJson(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  return raw ? JSON.parse(raw) : {}
}

function createPayment(sub, dueDate) {
  const payment = {
    object: 'payment',
    id: id('pay'),
    subscription: sub.id,
    customer: sub.customer,
    status: 'PENDING',
    dueDate,
    value: sub.value,
    billingType: 'UNDEFINED',
    invoiceUrl: `http://localhost:${port}/i/`,
  }
  payment.invoiceUrl += payment.id
  payments.set(payment.id, payment)
  return payment
}

async function confirm(payment) {
  payment.status = 'CONFIRMED'
  payment.confirmedDate = today()
  const response = await fetch(`${backendUrl}/api/billing/webhook/asaas`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'asaas-access-token': webhookToken,
    },
    body: JSON.stringify({
      id: id('evt'),
      event: 'PAYMENT_CONFIRMED',
      payment,
    }),
  })
  return response.status
}

const invoicePage = (p) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Fatura ${p.id}</title></head>
<body>
  <h1>Fatura (simulador do Asaas)</h1>
  <p>Valor: <strong data-testid="value">${p.value}</strong> · Vencimento ${p.dueDate}</p>
  <p>Situação: <strong data-testid="status">${p.status}</strong></p>
  ${
    p.status === 'PENDING' || p.status === 'OVERDUE'
      ? `<form method="post" action="/i/${p.id}/pay"><button type="submit">Pagar</button></form>`
      : ''
  }
</body></html>`

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`)
  const path = url.pathname
  try {
    // ---- Páginas e controle (não fazem parte da API do Asaas) ----
    if (req.method === 'GET' && path === '/health')
      return send(res, 200, { ok: true })
    if (req.method === 'GET' && path === '/__calls')
      return send(res, 200, calls)
    let m = path.match(/^\/i\/([\w-]+)$/)
    if (req.method === 'GET' && m) {
      const p = payments.get(m[1])
      return p
        ? send(res, 200, invoicePage(p), 'text/html')
        : send(res, 404, 'Fatura não encontrada', 'text/plain')
    }
    m = path.match(/^\/i\/([\w-]+)\/pay$/)
    if (req.method === 'POST' && m) {
      const p = payments.get(m[1])
      if (!p) return send(res, 404, 'Fatura não encontrada', 'text/plain')
      const status = await confirm(p)
      return send(
        res,
        200,
        `${invoicePage(p)}<p data-testid="webhook">webhook ${status}</p>`,
        'text/html',
      )
    }

    // ---- API v3 ----
    if (!path.startsWith('/v3/'))
      return send(res, 404, {
        errors: [{ code: 'not_found', description: 'Rota inexistente' }],
      })
    if (req.headers['access_token'] !== apiKey) {
      return send(res, 401, {
        errors: [
          {
            code: 'invalid_access_token',
            description: 'Chave de API inválida',
          },
        ],
      })
    }
    const body = ['POST', 'PUT'].includes(req.method)
      ? await readJson(req)
      : undefined
    calls.push({ method: req.method, path, body })
    const api = path.slice(3)

    if (req.method === 'POST' && api === '/customers') {
      if (!body.cpfCnpj)
        return send(res, 400, {
          errors: [
            { code: 'invalid_cpfCnpj', description: 'CPF/CNPJ obrigatório.' },
          ],
        })
      const customer = { object: 'customer', id: id('cus'), ...body }
      customers.set(customer.id, customer)
      return send(res, 200, customer)
    }
    if (req.method === 'POST' && api === '/subscriptions') {
      if (!customers.has(body.customer)) {
        return send(res, 400, {
          errors: [
            { code: 'invalid_customer', description: 'Cliente inexistente.' },
          ],
        })
      }
      const sub = {
        object: 'subscription',
        id: id('sub'),
        status: 'ACTIVE',
        deleted: false,
        ...body,
      }
      subscriptions.set(sub.id, sub)
      createPayment(sub, body.nextDueDate)
      return send(res, 200, sub)
    }
    m = api.match(/^\/subscriptions\/([\w-]+)\/payments$/)
    if (req.method === 'GET' && m) {
      const data = [...payments.values()].filter((p) => p.subscription === m[1])
      return send(res, 200, {
        object: 'list',
        hasMore: false,
        totalCount: data.length,
        limit: 100,
        offset: 0,
        data,
      })
    }
    m = api.match(/^\/subscriptions\/([\w-]+)$/)
    if (req.method === 'DELETE' && m) {
      const sub = subscriptions.get(m[1])
      if (!sub)
        return send(res, 404, {
          errors: [
            { code: 'not_found', description: 'Assinatura não encontrada.' },
          ],
        })
      sub.deleted = true
      // O Asaas remove as cobranças pendentes de uma assinatura removida.
      for (const p of payments.values())
        if (p.subscription === sub.id && p.status === 'PENDING')
          payments.delete(p.id)
      return send(res, 200, { deleted: true, id: sub.id })
    }
    return send(res, 404, {
      errors: [{ code: 'not_found', description: 'Rota inexistente' }],
    })
  } catch (err) {
    return send(res, 500, {
      errors: [{ code: 'stub_error', description: String(err) }],
    })
  }
})

server.listen(port, () =>
  console.log(`Simulador do Asaas em http://localhost:${port}`),
)
