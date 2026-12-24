import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Users } from 'lucide-react'
import { apiErrorMessage, householdApi } from '#/api/api'
import { FormError } from '#/components/form'
import { ErrorState } from '#/components/layout/states'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuth } from '#/features/auth/auth-store'
import { forgetPeople } from '#/features/household/people'
import { useAsync } from '#/hooks/use-async'

export const Route = createFileRoute('/_app/convite/$token')({
  component: InvitePage,
})

/** Convite da conta família: mostra quem convidou e aceita. */
function InvitePage() {
  const { token } = Route.useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const preview = useAsync(() => householdApi.preview(token), [token])

  async function accept() {
    setBusy(true)
    setError(null)
    try {
      await householdApi.accept(token)
      forgetPeople()
      await navigate({ to: '/dashboard' })
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const data = preview.data
  return (
    <div className="mx-auto max-w-lg py-6">
      {preview.error ? (
        <ErrorState error={preview.error} />
      ) : !data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <Card>
          <CardHeader>
            <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Users className="size-6" />
            </span>
            <CardTitle className="text-xl">
              {data.ownerName} convidou você para a conta família
            </CardTitle>
            <CardDescription>
              Vocês passam a usar as mesmas contas, cartões, metas e contas a
              pagar. Cada um lança com o próprio login.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!data.emailMatches ? (
              <FormError
                message={`Este convite foi enviado para ${data.email}, mas você entrou como ${user?.email}. Saia e entre (ou crie a conta) com ${data.email}.`}
              />
            ) : (
              data.hasOwnData && (
                <p className="rounded-lg bg-muted p-3 text-muted-foreground">
                  Você já tem contas cadastradas. Enquanto participar da conta
                  família, verá os dados de {data.ownerName}. Os seus ficam
                  guardados e voltam se você sair.
                </p>
              )
            )}
            <FormError message={error} />
          </CardContent>
          <CardFooter className="gap-2">
            <Button
              onClick={() => void accept()}
              disabled={busy || !data.emailMatches}
            >
              {busy ? 'Entrando…' : 'Aceitar convite'}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/dashboard">Agora não</Link>
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  )
}
