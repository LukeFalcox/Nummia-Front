import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Crown } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { PREMIUM_FEATURES, PRICING } from './pricing'
import { onPlanLimit } from './plan-limit'
import type { PlanLimitEvent } from './plan-limit'

const TITLES: Record<string, string> = {
  ACCOUNTS: 'Você chegou ao limite de contas do plano Grátis',
  GOALS: 'Você chegou ao limite de metas do plano Grátis',
  ASSISTANT_QUESTIONS: 'Você usou todas as perguntas do mês ao assistente',
  IMPORTS: 'Você já usou as importações de extrato do mês',
  HOUSEHOLD: 'Leve mais pessoas para a conta família',
  OPEN_FINANCE: 'Conectar bancos e corretoras faz parte do Premium',
}

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Oferta do Premium que abre quando a API recusa algo pelo limite do plano Grátis. */
export function UpgradeDialog() {
  const [event, setEvent] = useState<PlanLimitEvent | null>(null)

  useEffect(() => onPlanLimit(setEvent), [])

  const yearlySaving = PRICING.monthly * 12 - PRICING.yearly

  return (
    <Dialog open={!!event} onOpenChange={(open) => !open && setEvent(null)}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Crown className="size-5" />
          </div>
          <DialogTitle>
            {(event?.limit && TITLES[event.limit]) ??
              'Você chegou ao limite do plano Grátis'}
          </DialogTitle>
          <DialogDescription>
            {event?.message ??
              'Assine o Premium para continuar adicionando sem limites.'}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border bg-muted/40 p-4">
          <p className="text-sm font-medium">Com o Premium você tem:</p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {PREMIUM_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {feature}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <strong>{brl(PRICING.monthly)}</strong> por mês ou{' '}
            <strong>{brl(PRICING.yearly)}</strong> por ano (economia de{' '}
            {brl(yearlySaving)}). Pix, boleto ou cartão, e você cancela quando
            quiser.
          </p>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setEvent(null)}>
            Agora não
          </Button>
          <Button asChild onClick={() => setEvent(null)}>
            <Link to="/planos">
              <Crown /> Ver o Premium
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
