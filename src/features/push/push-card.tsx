import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { BellRing, X } from 'lucide-react'
import { apiErrorMessage, isApiError, pushApi } from '#/api/api'
import { FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { detectPlatform, useInstall } from '#/features/install/install-app'
import { disablePush, enablePush, pushState } from './push'

function pushErrorMessage(error: unknown) {
  return isApiError(error)
    ? apiErrorMessage(error)
    : 'O navegador não conseguiu ativar as notificações neste aparelho. Tente de novo em instantes.'
}

function usePush(userId: string) {
  const [state, setState] = useState(() => pushState(userId))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(pushErrorMessage(err))
    } finally {
      setBusy(false)
      setState(pushState(userId))
    }
  }

  return {
    state,
    busy,
    error,
    enable: () =>
      run(async () => {
        if ((await enablePush(userId)) === 'on') await pushApi.test()
      }),
    disable: () => run(disablePush),
    run,
  }
}

/** Configurações: ligar, testar e desligar as notificações neste aparelho. */
export function PushCard({ userId }: { userId: string }) {
  const { state, busy, error, enable, disable, run } = usePush(userId)
  const [notice, setNotice] = useState<string | null>(null)

  if (state === 'unsupported') return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BellRing className="size-4.5 text-primary" /> Notificações neste
          aparelho
        </CardTitle>
        <CardDescription>
          Contas a vencer, limites, metas e lembretes chegam na tela do
          aparelho, mesmo com o Nummia fechado.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {state === 'needs-install' && (
          <p className="text-sm">
            No iPhone, as notificações funcionam com o Nummia instalado na tela
            de início.{' '}
            <Link to="/baixar" className="font-medium text-primary underline">
              Ver como instalar
            </Link>
          </p>
        )}
        {state === 'blocked' && (
          <p className="text-sm">
            As notificações do Nummia estão bloqueadas neste aparelho. Libere
            nas configurações do aplicativo ou do navegador e volte aqui.
          </p>
        )}
        {state === 'off' && (
          <Button disabled={busy} onClick={() => void enable()}>
            {busy ? 'Ativando…' : 'Ativar notificações'}
          </Button>
        )}
        {state === 'on' && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setNotice(null)
                void run(async () => {
                  const sent = await pushApi.test()
                  setNotice(
                    sent > 0
                      ? 'Aviso de teste enviado.'
                      : 'Nenhum aparelho recebeu. Confira se a opção Notificações está ligada em Perfil e preferências.',
                  )
                })
              }}
            >
              Enviar um teste
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setNotice(null)
                void disable()
              }}
            >
              Desativar
            </Button>
          </div>
        )}
        {notice && state === 'on' && (
          <p className="text-sm text-muted-foreground" role="status">
            {notice}
          </p>
        )}
        <FormError message={error} />
      </CardContent>
    </Card>
  )
}

const DISMISSED_KEY = 'nummia.push-invite'

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null
  } catch {
    return false
  }
}

/** Convite no painel, só no celular com o app instalado, e some se dispensado. */
export function PushInvite({ userId }: { userId: string }) {
  const { installed } = useInstall()
  const { state, busy, error, enable } = usePush(userId)
  const [hidden, setHidden] = useState(wasDismissed)

  if (hidden || !installed || state !== 'off' || detectPlatform() === 'desktop')
    return null

  function dismiss() {
    setHidden(true)
    try {
      localStorage.setItem(DISMISSED_KEY, 'dismissed')
    } catch {
      // armazenamento indisponível: o convite volta na próxima visita
    }
  }

  return (
    <Card className="flex-row flex-wrap items-center gap-3 p-4">
      <BellRing className="size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Receba os avisos no celular</p>
        <p className="text-xs text-muted-foreground">
          Contas a vencer e limites, mesmo com o app fechado.
        </p>
      </div>
      <Button size="sm" disabled={busy} onClick={() => void enable()}>
        {busy ? 'Ativando…' : 'Ativar'}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Dispensar convite para ativar notificações"
        onClick={dismiss}
      >
        <X />
      </Button>
      <FormError message={error} />
    </Card>
  )
}
