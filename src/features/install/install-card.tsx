import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { LogoMark } from '#/components/brand/logo'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { detectPlatform, promptInstall, useInstall } from './install-app'

const DISMISSED_KEY = 'nummia.install-card'

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null
  } catch {
    return false
  }
}

/** Convite no dashboard para instalar o app. Só no celular, e some se dispensado. */
export function InstallCard() {
  const { canPrompt, installed } = useInstall()
  const [hidden, setHidden] = useState(wasDismissed)

  if (hidden || installed || detectPlatform() === 'desktop') return null

  function dismiss() {
    setHidden(true)
    try {
      localStorage.setItem(DISMISSED_KEY, 'dismissed')
    } catch {
      // armazenamento indisponível: o card volta na próxima visita
    }
  }

  return (
    <Card className="flex-row items-center gap-3 p-4">
      <LogoMark className="size-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Nummia no seu celular</p>
        <p className="text-xs text-muted-foreground">
          Abra direto da tela de início, como um app.
        </p>
      </div>
      {canPrompt ? (
        <Button size="sm" onClick={() => void promptInstall()}>
          Instalar
        </Button>
      ) : (
        <Button size="sm" asChild>
          <Link to="/baixar">Instalar</Link>
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Dispensar convite para instalar"
        onClick={dismiss}
      >
        <X />
      </Button>
    </Card>
  )
}
