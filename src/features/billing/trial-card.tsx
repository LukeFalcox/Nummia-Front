import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Crown, X } from 'lucide-react'
import { billingApi } from '#/api/api'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { useAsync } from '#/hooks/use-async'
import { formatDate } from '#/lib/utils'
import { trialCountdown, trialDaysLeft } from './trial'

/** Nos últimos dias o aviso volta, mesmo para quem já dispensou. */
const LAST_DAYS = 3
const dismissedKey = (userId: string) => `nummia.trial-card.${userId}`

function wasDismissed(userId: string) {
  try {
    return localStorage.getItem(dismissedKey(userId)) !== null
  } catch {
    return false
  }
}

/** Aviso no dashboard durante o teste grátis do Premium. */
export function TrialCard({ userId }: { userId: string }) {
  const { data } = useAsync(() => billingApi.plan(), [userId], 'trial-card')
  const [hidden, setHidden] = useState(() => wasDismissed(userId))
  const days = trialDaysLeft(data)

  if (days === null || !data?.trialEndsOn) return null
  // Quem já gerou a fatura não precisa do convite para assinar.
  if (data.subscription?.status === 'PENDING') return null
  const ending = days <= LAST_DAYS
  if (hidden && !ending) return null

  function dismiss() {
    setHidden(true)
    try {
      localStorage.setItem(dismissedKey(userId), 'dismissed')
    } catch {
      // armazenamento indisponível: o aviso volta na próxima visita
    }
  }

  const until = formatDate(data.trialEndsOn, { day: 'numeric', month: 'long' })
  return (
    <Card className="flex-row items-center gap-3 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
        <Crown className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          Premium grátis: {trialCountdown(days)}
        </p>
        <p className="text-xs text-muted-foreground">
          {ending
            ? `Vale até ${until}. Depois você volta para o Grátis, sem perder nada do que lançou.`
            : `Use tudo sem limite até ${until}. Não pedimos cartão.`}
        </p>
      </div>
      <Button size="sm" variant={ending ? 'default' : 'outline'} asChild>
        <Link to="/planos">Ver planos</Link>
      </Button>
      {!ending && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Dispensar aviso do teste grátis"
          onClick={dismiss}
        >
          <X />
        </Button>
      )}
    </Card>
  )
}
