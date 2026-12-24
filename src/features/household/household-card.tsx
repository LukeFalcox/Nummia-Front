import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { Copy, Crown, Mail, UserMinus, Users } from 'lucide-react'
import {
  apiErrorMessage,
  apiFieldErrors,
  householdApi,
  isPlanLimitError,
} from '#/api/api'
import type { InviteCreated } from '#/api/types'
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
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuth } from '#/features/auth/auth-store'
import { PRICING } from '#/features/billing/pricing'
import { forgetPeople } from '#/features/household/people'
import { useAsync } from '#/hooks/use-async'
import { formatDate, getInitials } from '#/lib/utils'

/** Conta família/casal: convidar, ver quem participa, remover ou sair. */
export function HouseholdCard() {
  const { user } = useAuth()
  const { data, error, isLoading, reload } = useAsync(
    () => householdApi.overview(),
    [],
  )
  const [created, setCreated] = useState<InviteCreated | null>(null)
  const [copied, setCopied] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const email = String(new FormData(form).get('email')).trim()
    setBusy(true)
    setMessage(null)
    setFieldError(undefined)
    try {
      setCreated(await householdApi.invite(email))
      setCopied(false)
      form.reset()
      forgetPeople()
      void reload()
    } catch (err) {
      if (!isPlanLimitError(err)) {
        const fields = apiFieldErrors(err)
        if (fields.email) setFieldError(fields.email)
        else setMessage(apiErrorMessage(err))
      }
    } finally {
      setBusy(false)
    }
  }

  async function run(action: () => Promise<unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setMessage(null)
    try {
      await action()
      forgetPeople()
      void reload()
    } catch (err) {
      setMessage(apiErrorMessage(err))
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const isMember = data?.role === 'MEMBER'
  const isOwnerView = data && !isMember
  // No Grátis, sem vaga, a oferta do Premium entra no lugar do formulário.
  const canInvite =
    isOwnerView &&
    (data.premium || data.people.length + data.invites.length < data.maxMembers)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-5" /> Conta família
          <Badge variant="outline" className="gap-1">
            <Crown className="size-3" /> Premium
          </Badge>
        </CardTitle>
        <CardDescription>
          Até {data?.maxMembers ?? PRICING.free.people} pessoas no mesmo
          orçamento: as mesmas contas, cartões, metas e contas a pagar, cada uma
          lançando do próprio celular, com o próprio login.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <FormError message={apiErrorMessage(error)} />
        ) : isLoading && !data ? (
          <Skeleton className="h-24" />
        ) : (
          <>
            {data && data.people.length > 1 && (
              <ul className="divide-y rounded-lg border">
                {data.people.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                      {getInitials(p.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {p.name}
                        {p.id === user?.id ? ' (você)' : ''}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.email}
                        {p.owner
                          ? ' · criou a conta'
                          : p.since
                            ? ` · desde ${formatDate(p.since.slice(0, 10))}`
                            : ''}
                      </p>
                    </div>
                    {data.role === 'OWNER' && !p.owner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${p.name}`}
                        onClick={() =>
                          void run(
                            () => householdApi.removeMember(p.id),
                            `Remover ${p.name} da conta família? Os lançamentos que ela fez continuam aqui.`,
                          )
                        }
                      >
                        <UserMinus />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {isMember && (
              <div className="space-y-2 text-sm">
                <p>
                  Você está usando a conta de <strong>{data.owner.name}</strong>
                  . Os seus dados de antes ficam guardados e voltam se você
                  sair.
                </p>
                <Button
                  variant="outline"
                  onClick={() =>
                    void run(
                      () => householdApi.leave(),
                      'Sair da conta família? Você volta a ver só os seus dados.',
                    )
                  }
                >
                  Sair da conta família
                </Button>
              </div>
            )}

            {isOwnerView && !canInvite && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-3 text-sm">
                <span>
                  {data.maxMembers > 1
                    ? `No Grátis cabem ${data.maxMembers} pessoas. No Premium, até ${PRICING.premium.people}.`
                    : 'Assine o Premium para convidar quem divide as contas com você.'}
                </span>
                <Button asChild size="sm">
                  <Link to="/planos">Ver o Premium</Link>
                </Button>
              </div>
            )}

            {canInvite && (
              <form
                onSubmit={invite}
                className="flex items-end gap-2"
                noValidate
              >
                <Field
                  label="Convidar por e-mail"
                  htmlFor="invite-email"
                  error={fieldError}
                  className="flex-1"
                >
                  <Input
                    id="invite-email"
                    name="email"
                    type="email"
                    required
                    placeholder="email@exemplo.com"
                  />
                </Field>
                <Button type="submit" disabled={busy}>
                  <Mail /> {busy ? 'Enviando…' : 'Convidar'}
                </Button>
              </form>
            )}

            {created && (
              <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                <p>
                  Convite enviado para <strong>{created.email}</strong>. Se
                  preferir, mande o link pelo WhatsApp (vale até{' '}
                  {formatDate(created.expiresAt.slice(0, 10))}):
                </p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={created.link}
                    aria-label="Link do convite"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void copy(created.link)}
                  >
                    <Copy /> {copied ? 'Copiado' : 'Copiar'}
                  </Button>
                </div>
              </div>
            )}

            {isOwnerView && data.invites.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  Convites pendentes
                </p>
                <ul className="space-y-1">
                  {data.invites.map((i) => (
                    <li
                      key={i.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="truncate">
                        {i.email}{' '}
                        <span className="text-xs text-muted-foreground">
                          · vale até {formatDate(i.expiresAt.slice(0, 10))}
                        </span>
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          void run(() => householdApi.cancelInvite(i.id))
                        }
                      >
                        Cancelar
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <FormError message={message} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
