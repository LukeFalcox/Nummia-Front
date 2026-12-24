import { useEffect, useState } from 'react'
import { ExternalLink, MessageCircle } from 'lucide-react'
import { accountApi, apiErrorMessage, whatsappApi } from '#/api/api'
import type { WhatsappLinkCode } from '#/api/api'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { NativeSelect } from '#/components/ui/native-select'
import { useAsync } from '#/hooks/use-async'

/** Conectar o WhatsApp para lançar gastos por mensagem. Some se o servidor não tiver o recurso. */
export function WhatsappCard() {
  const { data, reload } = useAsync(() => whatsappApi.status(), [])
  const connected = data?.connected ?? false
  const { data: accounts } = useAsync(
    () => (connected ? accountApi.list() : Promise.resolve([])),
    [connected],
  )
  const [code, setCode] = useState<WhatsappLinkCode | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A conexão termina no WhatsApp: ao voltar para o app, confere se já valeu.
  const waiting = code !== null && !connected
  useEffect(() => {
    if (!waiting) return
    const check = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [waiting, reload])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!data?.available) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageCircle className="size-5" /> Lançar pelo WhatsApp
        </CardTitle>
        <CardDescription>
          Mande “mercado 87” e o gasto entra no Nummia, já com a categoria.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {connected ? (
          <>
            <p>
              WhatsApp conectado
              {data.phone && (
                <>
                  : <strong>{data.phone}</strong>
                </>
              )}
              .
            </p>
            <Field
              label="Conta dos lançamentos"
              htmlFor="whatsapp-account"
              hint="Para usar outra, escreva o nome dela no fim: “mercado 87 nubank”."
            >
              <NativeSelect
                id="whatsapp-account"
                value={data.defaultAccountId ?? ''}
                disabled={busy}
                onChange={(e) => {
                  const id = e.target.value || null
                  void run(() => whatsappApi.setDefaultAccount(id))
                }}
              >
                <option value="">Escolher automaticamente</option>
                {accounts?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {!data.repliesAvailable && (
              <p className="rounded-lg bg-muted p-3">
                As confirmações deste mês acabaram. Pode continuar mandando: os
                gastos entram do mesmo jeito, só sem resposta.
              </p>
            )}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (!window.confirm('Desconectar este WhatsApp do Nummia?'))
                  return
                setCode(null)
                void run(() => whatsappApi.disconnect())
              }}
            >
              Desconectar
            </Button>
          </>
        ) : code ? (
          <>
            <p>
              Envie a mensagem <strong>{code.message}</strong> para o Nummia, do
              WhatsApp que você quer conectar. Ela vale por 15 minutos.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={code.link} target="_blank" rel="noreferrer">
                  <ExternalLink /> Abrir o WhatsApp
                </a>
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void run(() => Promise.resolve())}
              >
                Já enviei
              </Button>
            </div>
          </>
        ) : (
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => setCode(await whatsappApi.createCode()))
            }
          >
            <MessageCircle /> Conectar WhatsApp
          </Button>
        )}
        <FormError message={error} />
      </CardContent>
    </Card>
  )
}
