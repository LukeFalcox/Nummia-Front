/**
 * Notificações no aparelho (Web Push). O navegador registra este aparelho no serviço de push
 * dele, o endereço vai para o back-end, e o service worker (public/sw.js) mostra o aviso mesmo
 * com o Nummia fechado.
 */
import { pushApi } from '#/api/api'
import { detectPlatform } from '#/features/install/install-app'
import { env } from '#/lib/env'

/** Quem ativou neste aparelho: outra conta no mesmo aparelho precisa ativar a dela. */
const OWNER_KEY = 'nummia.push'

export type PushState =
  /** O navegador não oferece, ou o app está em modo demonstração. */
  | 'unsupported'
  /** No iPhone só funciona com o Nummia instalado na tela de início. */
  | 'needs-install'
  /** A pessoa bloqueou: só ela libera, nas configurações do aparelho. */
  | 'blocked'
  | 'off'
  | 'on'

function readOwner() {
  try {
    return localStorage.getItem(OWNER_KEY)
  } catch {
    return null
  }
}

function saveOwner(userId: string | null) {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, userId)
    else localStorage.removeItem(OWNER_KEY)
  } catch {
    // Sem armazenamento, o cartão volta a oferecer na próxima visita.
  }
}

export function pushState(userId: string): PushState {
  if (env.useMocks || !import.meta.env.PROD) return 'unsupported'
  if (!('serviceWorker' in navigator) || !('PushManager' in window))
    return detectPlatform() === 'ios' ? 'needs-install' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && readOwner() === userId
    ? 'on'
    : 'off'
}

function toBytes(base64url: string) {
  const text = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(text, (c) => c.charCodeAt(0))
}

function sameKey(subscription: PushSubscription, key: Uint8Array) {
  const current = subscription.options.applicationServerKey
  if (!current) return false
  const bytes = new Uint8Array(current)
  return bytes.length === key.length && bytes.every((b, i) => b === key[i])
}

/** Registra o aparelho no navegador e no back-end. Repetir não tem efeito colateral. */
async function register() {
  const key = toBytes(await pushApi.key())
  const { pushManager } = await navigator.serviceWorker.ready
  let subscription = await pushManager.getSubscription()
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  })
  const { endpoint, keys } = subscription.toJSON()
  await pushApi.subscribe({
    endpoint: endpoint ?? '',
    p256dh: keys?.p256dh ?? '',
    auth: keys?.auth ?? '',
  })
}

/** Chamar a partir de um toque: é quando o navegador aceita pedir a permissão. */
export async function enablePush(userId: string): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'blocked'
  if (permission !== 'granted') return 'off'
  await register()
  saveOwner(userId)
  return 'on'
}

/** Sem sessão (`tellServer` falso), só o navegador é avisado. */
export async function disablePush(tellServer = true) {
  saveOwner(null)
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  // Sem o registro no navegador, o serviço de push recusa os envios e o back-end apaga o
  // endereço sozinho; avisar antes só evita a tentativa.
  await Promise.allSettled([
    ...(tellServer ? [pushApi.unsubscribe(subscription.endpoint)] : []),
    subscription.unsubscribe(),
  ])
}

/** Ao abrir o app: o endereço do aparelho pode mudar com o tempo, então registra de novo. */
export function refreshPush(userId: string) {
  if (pushState(userId) === 'on') register().catch(() => undefined)
}
