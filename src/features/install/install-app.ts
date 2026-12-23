import { useSyncExternalStore } from 'react'

/** Evento do Chrome/Edge que abre a janela de instalação (ainda fora do lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type Platform = 'android' | 'ios' | 'desktop'

interface InstallState {
  /** O navegador deixa abrir a janela de instalação por um botão nosso. */
  canPrompt: boolean
  /** Aberto como app (tela de início) ou recém-instalado nesta aba. */
  installed: boolean
}

let promptEvent: BeforeInstallPromptEvent | null = null
let state: InstallState = { canPrompt: false, installed: isStandalone() }
const listeners = new Set<() => void>()

function update(next: Partial<InstallState>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // Safari do iPhone/iPad
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function detectPlatform(): Platform {
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  // O iPad se apresenta como Mac, mas tem tela de toque.
  if (
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  )
    return 'ios'
  return 'desktop'
}

/** Navegador embutido de rede social (link da bio, por exemplo): não instala apps. */
export function isInAppBrowser() {
  return /instagram|fban|fbav|linkedinapp/i.test(navigator.userAgent)
}

/**
 * Chamar uma vez, antes do React: o evento de instalação pode disparar cedo.
 * O service worker só entra no build, para não atrapalhar o `vite dev`.
 */
export function initInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as BeforeInstallPromptEvent
    update({ canPrompt: true })
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    update({ canPrompt: false, installed: true })
  })

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      // Sem ele o site funciona igual; só falta a tela de "sem internet".
      navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    })
  }
}

/** Abre a janela de instalação do navegador. O evento só vale para um uso. */
export async function promptInstall() {
  const event = promptEvent
  if (!event) return
  promptEvent = null
  update({ canPrompt: false })
  await event.prompt()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useInstall() {
  return useSyncExternalStore(subscribe, () => state)
}
