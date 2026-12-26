/*
 * Service worker do app instalado. Guarda a tela de "sem internet" e os arquivos
 * de /assets (código, estilos e fonte), para o app abrir sem baixar tudo de novo.
 * O nome desses arquivos muda quando o conteúdo muda, então a cópia nunca fica
 * velha. A página e os dados vêm sempre da rede: nenhuma informação financeira
 * fica gravada no aparelho.
 *
 * A exceção é o extrato que chega pelo botão Compartilhar do Android
 * (share_target do site.webmanifest): ele fica guardado só até a tela de
 * importação abrir, que o lê e apaga (src/features/import/shared-statement.ts).
 */
const CACHE = 'nummia-offline-v1'
const OFFLINE_URL = '/offline.html'
const ASSETS_CACHE = 'nummia-assets-v1'
/** Cobre umas três versões do site; passou disso, saem os mais antigos. */
const MAX_ASSETS = 300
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

/** O Cloudflare pode devolver HTML no lugar de um arquivo recém-publicado: não guardar. */
function isValidAsset(response) {
  const type = response.headers.get('content-type') || ''
  return response.status === 200 && type !== '' && !type.includes('text/html')
}

async function trimAssets(cache) {
  const keys = await cache.keys()
  await Promise.all(
    keys
      .slice(0, Math.max(0, keys.length - MAX_ASSETS))
      .map((k) => cache.delete(k)),
  )
}

async function asset(event) {
  const { request } = event
  const cache = await caches.open(ASSETS_CACHE).catch(() => null)
  // `reload` vem da recuperação da tela em branco (index.html), que quer a rede.
  if (cache && request.cache !== 'reload') {
    const saved = await cache.match(request, { ignoreVary: true })
    if (saved) return saved
  }
  const response = await fetch(request)
  if (cache && isValidAsset(response)) {
    const copy = response.clone()
    event.waitUntil(
      cache
        .put(request, copy)
        .then(() => trimAssets(cache))
        // Sem espaço no aparelho: segue pela rede.
        .catch(() => undefined),
    )
  }
  return response
}

/** Aviso enviado pelo back-end (com.devfalco.nummia.push.PushMessage). */
self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data?.json() ?? {}
  } catch {
    // Conteúdo inesperado: o navegador exige mostrar algo mesmo assim.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Nummia', {
      body: message.body || 'Você tem um aviso novo.',
      icon: '/icon-192.png',
      badge: '/icon-notificacao.png',
      lang: 'pt-BR',
      tag: message.tag,
      data: { url: message.url },
    }),
  )
})

/** Tocar no aviso abre a tela dele, na janela que já estiver aberta. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(
    event.notification.data?.url || '/dashboard',
    self.location.origin,
  )
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      if (windows.length > 0) {
        const client = windows.find((w) => w.focused) ?? windows[0]
        await client.focus().catch(() => undefined)
        client.postMessage({
          type: 'nummia.abrir',
          url: url.pathname + url.search,
        })
        return
      }
      await self.clients.openWindow(url.href)
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    event.request.method === 'GET' &&
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(asset(event))
    return
  }
  if (event.request.method === 'POST' && url.pathname === SHARE_URL) {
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
