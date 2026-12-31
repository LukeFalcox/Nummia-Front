import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { apiErrorMessage, openFinanceApi } from '#/api/api'
import type { OpenFinanceConnection } from '#/api/types'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'

/** Conecta a própria carteira colando o código (itemId) da conexão no MeuPluggy. */
export function MeuPluggyDialog({
  open,
  connection,
  onOpenChange,
  onConnected,
}: {
  open: boolean
  /** Conexão que troca de código depois de renovar a autorização. */
  connection?: OpenFinanceConnection
  onOpenChange: (open: boolean) => void
  onConnected: (saved: OpenFinanceConnection) => void
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setCode('')
    setError(null)
  }, [open])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!code.trim()) return setError('Cole o código da conexão.')
    setBusy(true)
    setError(null)
    try {
      const saved = await openFinanceApi.register(code.trim(), connection?.id)
      onOpenChange(false)
      onConnected(saved)
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {connection ? 'Trocar código do MeuPluggy' : 'Conectar MeuPluggy'}
          </DialogTitle>
          <DialogDescription>
            {connection
              ? 'O código pode mudar quando você renova a autorização, uma vez por ano.'
              : 'Sua carteira chega sozinha, uma vez por dia. É grátis e só vale para a sua conta.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Entre no{' '}
              <a
                href="https://passport.pluggy.ai"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                MeuPluggy
              </a>{' '}
              e conecte a sua corretora.
            </li>
            <li>
              Em <strong>Acesso via API</strong>, marque a conexão da corretora
              e copie o código dela (itemId).
            </li>
            {!connection && <li>Repita aqui para cada banco ou corretora.</li>}
          </ol>
          <Field label="Código da conexão" htmlFor="meupluggy-code">
            <Input
              id="meupluggy-code"
              value={code}
              maxLength={64}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Conectando...' : connection ? 'Trocar' : 'Conectar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
