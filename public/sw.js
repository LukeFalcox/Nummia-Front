/*
 * Service worker do app instalado. Guarda só a tela de "sem internet":
 * páginas, scripts e dados vêm sempre da rede, para nunca mostrar versão
 * velha nem deixar informação financeira gravada no aparelho.
 */
const CACHE = 'nummia-offline-v1'
const OFFLINE_URL = '/offline.html'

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

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      async () => (await caches.match(OFFLINE_URL)) ?? Response.error(),
    ),
  )
})
