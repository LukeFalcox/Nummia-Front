import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, Download, ShieldCheck, ShieldOff } from 'lucide-react'
import { apiErrorMessage, twoFactorApi } from '#/api/api'
import type { TwoFactorSetup } from '#/api/types'
import { Field, FormError } from '#/components/form'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { authStore } from '#/features/auth/auth-store'
import { useAsync } from '#/hooks/use-async'

type DialogKind = 'enable' | 'disable' | 'regenerate' | null

/** Cartão "Verificação em duas etapas" das Configurações. */
export function TwoFactorCard() {
  const status = useAsync(() => twoFactorApi.status())
  const [dialog, setDialog] = useState<DialogKind>(null)

  function syncUser(enabled: boolean) {
    const user = authStore.getUser()
    if (user) authStore.setUser({ ...user, twoFactorEnabled: enabled })
    void status.reload()
  }

  const enabled = status.data?.enabled ?? false

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Verificação em duas etapas
          {status.data &&
            (enabled ? (
              <Badge variant="income">
                <ShieldCheck /> Ativada
              </Badge>
            ) : (
              <Badge variant="outline">Desativada</Badge>
            ))}
        </CardTitle>
        <CardDescription>
          Além da senha, pede um código do app autenticador (Google
          Authenticator, Microsoft Authenticator, Authy, 1Password…) ao entrar.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {status.isLoading && !status.data ? (
          <Skeleton className="h-9 w-40" />
        ) : status.error ? (
          <FormError message={apiErrorMessage(status.error)} />
        ) : enabled ? (
          <>
            <p className="text-sm text-muted-foreground">
              {status.data?.enabledAt &&
                `Ativada em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(status.data.enabledAt))}. `}
              Você tem{' '}
              <strong className="text-foreground">
                {status.data?.recoveryCodesRemaining ?? 0}
              </strong>{' '}
              código(s) de recuperação não usado(s).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDialog('regenerate')}>
                Gerar novos códigos de recuperação
              </Button>
              <Button variant="outline" onClick={() => setDialog('disable')}>
                <ShieldOff /> Desativar
              </Button>
            </div>
          </>
        ) : (
          <div>
            <Button
              className="h-auto min-h-9 max-w-full whitespace-normal"
              onClick={() => setDialog('enable')}
            >
              <ShieldCheck /> Ativar verificação em duas etapas
            </Button>
          </div>
        )}
      </CardContent>

      {dialog === 'enable' && (
        <EnableDialog
          onClose={() => setDialog(null)}
          onEnabled={() => syncUser(true)}
        />
      )}
      {dialog === 'disable' && (
        <DisableDialog
          onClose={() => setDialog(null)}
          onDisabled={() => syncUser(false)}
        />
      )}
      {dialog === 'regenerate' && (
        <RegenerateDialog
          onClose={() => setDialog(null)}
          onRegenerated={() => void status.reload()}
        />
      )}
    </Card>
  )
}

function CodeInput({ id = 'code' }: { id?: string }) {
  return (
    <Input
      id={id}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="000000"
      className="text-center font-mono text-lg tracking-[0.4em]"
    />
  )
}

function EnableDialog({
  onClose,
  onEnabled,
}: {
  onClose: () => void
  onEnabled: () => void
}) {
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [codes, setCodes] = useState<Array<string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    twoFactorApi
      .setup()
      .then(async (data) => {
        // O QR code é gerado no navegador: o segredo não passa por nenhum serviço externo.
        const image = await QRCode.toDataURL(data.otpauthUri, {
          width: 200,
          margin: 1,
        })
        if (!cancelled) {
          setSetup(data)
          setQr(image)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(apiErrorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code')).trim()
    if (!/^\d{6}$/.test(code)) {
      setError('Digite o código de 6 dígitos que aparece no app.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await twoFactorApi.enable(code)
      setCodes(result.recoveryCodes)
      onEnabled()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {codes ? (
          <RecoveryCodesView
            title="Verificação ativada"
            codes={codes}
            onDone={onClose}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Ativar verificação em duas etapas</DialogTitle>
              <DialogDescription>
                1. No app autenticador, escaneie o QR code (ou digite a chave).
                2. Digite o código de 6 dígitos que aparecer.
              </DialogDescription>
            </DialogHeader>
            <div className="grid justify-items-center gap-3">
              {qr ? (
                <img
                  src={qr}
                  alt="QR code para cadastrar a Nummia no app autenticador"
                  className="size-[200px] rounded-md border bg-white p-1"
                />
              ) : (
                <Skeleton className="size-[200px]" />
              )}
              {setup && (
                <div className="grid w-full gap-1 text-center">
                  <p className="text-xs text-muted-foreground">
                    Não consegue escanear? Digite esta chave no app:
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <code className="rounded bg-muted px-2 py-1 font-mono text-xs break-all">
                      {setup.secret.match(/.{1,4}/g)?.join(' ')}
                    </code>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Copiar chave"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(setup.secret)
                          .then(() => setCopied(true))
                      }}
                    >
                      {copied ? <Check /> : <Copy />}
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
              <Field label="Código do app" htmlFor="enable-code">
                <CodeInput id="enable-code" />
              </Field>
              <FormError message={error} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting || !setup}>
                  {submitting ? 'Ativando…' : 'Ativar'}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DisableDialog({
  onClose,
  onDisabled,
}: {
  onClose: () => void
  onDisabled: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    const code = String(form.get('code')).trim()
    if (!password || !code) {
      setError('Informe a senha e um código.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await twoFactorApi.disable(password, code)
      onDisabled()
      onClose()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Desativar verificação em duas etapas</DialogTitle>
          <DialogDescription>
            Sua conta ficará protegida só pela senha. Confirme com a senha e um
            código do app (ou um código de recuperação).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Field label="Senha" htmlFor="disable-password">
            <Input
              id="disable-password"
              name="password"
              type="password"
              autoComplete="current-password"
              autoFocus
            />
          </Field>
          <Field label="Código do app ou de recuperação" htmlFor="disable-code">
            <Input
              id="disable-code"
              name="code"
              autoComplete="one-time-code"
              maxLength={11}
              placeholder="000000"
            />
          </Field>
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? 'Desativando…' : 'Desativar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RegenerateDialog({
  onClose,
  onRegenerated,
}: {
  onClose: () => void
  onRegenerated: () => void
}) {
  const [codes, setCodes] = useState<Array<string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code')).trim()
    if (!/^\d{6}$/.test(code)) {
      setError('Digite o código de 6 dígitos que aparece no app.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await twoFactorApi.regenerateRecoveryCodes(code)
      setCodes(result.recoveryCodes)
      onRegenerated()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {codes ? (
          <RecoveryCodesView
            title="Novos códigos de recuperação"
            codes={codes}
            onDone={onClose}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Gerar novos códigos de recuperação</DialogTitle>
              <DialogDescription>
                Os códigos atuais deixarão de funcionar. Confirme com o código
                do app autenticador.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
              <Field label="Código do app" htmlFor="regenerate-code">
                <CodeInput id="regenerate-code" />
              </Field>
              <FormError message={error} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Gerando…' : 'Gerar novos códigos'}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Mostra os códigos de recuperação (uma única vez), com copiar e baixar. */
function RecoveryCodesView({
  title,
  codes,
  onDone,
}: {
  title: string
  codes: Array<string>
  onDone: () => void
}) {
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = codes.join('\n')

  function download() {
    const blob = new Blob(
      [
        `Nummia - códigos de recuperação da verificação em duas etapas\n` +
          `Cada código pode ser usado uma única vez.\n\n${text}\n`,
      ],
      { type: 'text/plain;charset=utf-8' },
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nummia-codigos-de-recuperacao.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Guarde estes códigos em um lugar seguro. Se perder o celular, use um
          deles para entrar. Eles não serão mostrados de novo.
        </DialogDescription>
      </DialogHeader>
      <ul className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-4 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => setCopied(true))
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? 'Copiados' : 'Copiar'}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <Download /> Baixar .txt
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        Guardei os códigos de recuperação em um lugar seguro.
      </label>
      <DialogFooter>
        <Button onClick={onDone} disabled={!saved}>
          Concluir
        </Button>
      </DialogFooter>
    </>
  )
}
