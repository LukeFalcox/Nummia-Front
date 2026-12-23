/**
 * Extrato recebido pelo botão Compartilhar do Android. O service worker
 * (public/sw.js) recebe o arquivo e o deixa em um cache próprio; aqui ele é
 * lido uma vez só e apagado do aparelho.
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
