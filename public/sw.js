/*
 * Service worker do app instalado. Guarda só a tela de "sem internet":
 * páginas, scripts e dados vêm sempre da rede, para nunca mostrar versão
 * velha nem deixar informação financeira gravada no aparelho.
 *
 * A exceção é o extrato que chega pelo botão Compartilhar do Android
 * (share_target do site.webmanifest): ele fica guardado só até a tela de
 * importação abrir, que o lê e apaga (src/features/import/shared-statement.ts).
 */
const CACHE = 'nummia-offline-v1'
const OFFLINE_URL = '/offline.html'
const SHARE_URL = '/receber-extrato'
const SHARE_CACHE = 'nummia-extrato-compartilhado'
const SHARE_KEY = '/extrato-compartilhado'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(OFFLINE_URL, { cache: 'reload' })
      if (!response.ok) throw new Error('offline.html indisponível')
      // O Cloudflare Pages redireciona /offline.html para /offline, e o navegador
      // recusa resposta redirecionada em navegação. Por isso a cópia "limpa".
      const page = new Response(await response.blob(), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
      const cache = await caches.open(CACHE)
      await cache.put(OFFLINE_URL, page)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((n) => n.startsWith('nummia-offline-') && n !== CACHE)
          .map((n) => caches.delete(n)),
      )
      await self.clients.claim()
    })(),
  )
})

async function receiveStatement(request) {
  try {
    const file = (await request.formData()).get('extrato')
    if (file instanceof File) {
      const cache = await caches.open(SHARE_CACHE)
      await cache.put(
        SHARE_KEY,
        new Response(file, {
          headers: {
            'X-File-Name': encodeURIComponent(file.name),
            'X-Received-At': String(Date.now()),
          },
        }),
      )
    }
  } catch {
    // Sem o arquivo, a pessoa cai em Movimentações e pode importar por lá.
  }
  return Response.redirect('/movimentacoes', 303)
}

self.addEventListener('fetch', (event) => {
  if (
    event.request.method === 'POST' &&
    new URL(event.request.url).pathname === SHARE_URL
  ) {
    event.respondWith(receiveStatement(event.request))
    return
  }
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      async () => (await caches.match(OFFLINE_URL)) ?? Response.error(),
    ),
  )
})
