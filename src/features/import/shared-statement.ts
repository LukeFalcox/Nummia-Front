/**
 * Extrato que espera no aparelho para ser importado: recebido pelo botão Compartilhar
 * do Android (o service worker, public/sw.js, deixa o arquivo em um cache próprio) ou
 * vindo do Raio-X, antes do cadastro. Ele é lido uma vez só e apagado.
 */
const CACHE = 'nummia-extrato-compartilhado'
const KEY = '/extrato-compartilhado'
/** Depois disso o arquivo esquecido é descartado em vez de aberto. */
const MAX_AGE_MS = 60 * 60 * 1000

async function read(): Promise<Response | null> {
  if (!('caches' in window) || !(await caches.has(CACHE))) return null
  const response = await (await caches.open(CACHE)).match(KEY)
  const receivedAt = Number(response?.headers.get('X-Received-At'))
  if (response && Date.now() - receivedAt < MAX_AGE_MS) return response
  await caches.delete(CACHE)
  return null
}

/** Há um extrato esperando para ser aberto? */
export async function hasSharedStatement(): Promise<boolean> {
  try {
    return !!(await read())
  } catch {
    return false
  }
}

/**
 * Guarda no aparelho o extrato do Raio-X até a pessoa criar a conta ou entrar. Sem
 * cadastro em uma hora, ele é descartado.
 */
export async function keepXrayStatement(file: File): Promise<void> {
  const cache = await caches.open(CACHE)
  await cache.put(
    KEY,
    new Response(file, {
      headers: {
        'X-Received-At': String(Date.now()),
        'X-File-Name': encodeURIComponent(file.name),
        'X-Origin': 'raio-x',
      },
    }),
  )
}

/** Há um extrato vindo do Raio-X esperando a conta ser criada? */
export async function hasXrayStatement(): Promise<boolean> {
  try {
    return (await read())?.headers.get('X-Origin') === 'raio-x'
  } catch {
    return false
  }
}

/** Entrega o extrato compartilhado e o apaga do aparelho. */
export async function takeSharedStatement(): Promise<File | null> {
  try {
    const response = await read()
    if (!response) return null
    const name = decodeURIComponent(response.headers.get('X-File-Name') ?? '')
    const file = new File([await response.blob()], name || 'extrato')
    await caches.delete(CACHE)
    return file
  } catch {
    return null
  }
}
