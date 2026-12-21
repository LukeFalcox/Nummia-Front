/**
 * Aviso de "limite do plano Grátis atingido" (HTTP 402 da API). O interceptor do
 * api.ts publica; a janela de oferta do Premium (UpgradeDialog) escuta.
 */
export type PlanLimit =
  | 'ACCOUNTS'
  | 'GOALS'
  | 'ASSISTANT_QUESTIONS'
  | 'IMPORTS'
  | 'HOUSEHOLD'
  | 'OPEN_FINANCE'

export interface PlanLimitEvent {
  limit?: PlanLimit
  message?: string
}

type Listener = (event: PlanLimitEvent) => void
const listeners = new Set<Listener>()

export function notifyPlanLimit(event: PlanLimitEvent) {
  listeners.forEach((listener) => listener(event))
}

export function onPlanLimit(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
