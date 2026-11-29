import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import {
  apiErrorMessage,
  apiErrorStatus,
  apiFieldErrors,
  authApi,
} from '#/api/api'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'

export const Route = createFileRoute('/_auth/redefinir-senha')({
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ResetPasswordPage,
})

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/

function ResetPasswordPage() {
  const { token } = Route.useSearch()
  const [done, setDone] = useState(false)
  const [invalidLink, setInvalidLink] = useState<string | null>(
    token ? null : 'O link de redefinição está incompleto.',
  )
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    const form = new FormData(event.currentTarget)
    const newPassword = String(form.get('password'))
    const errors: Record<string, string> = {}
    if (!PASSWORD_RULE.test(newPassword))
      errors.password = 'Use de 8 a 72 caracteres, com letras e números.'
    if (newPassword !== String(form.get('confirm')))
      errors.confirm = 'As senhas não coincidem.'
    setFieldErrors(errors)
    setError(null)
    if (Object.keys(errors).length > 0) return
    setSubmitting(true)
    try {
      await authApi.resetPassword({ token, newPassword })
      setDone(true)
    } catch (err) {
      if (apiErrorStatus(err) === 422) {
        setInvalidLink(apiErrorMessage(err))
        return
      }
      const fields = apiFieldErrors(err)
      if (fields.newPassword) setFieldErrors({ password: fields.newPassword })
      else setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="space-y-6">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <CircleCheck className="size-6" />
        </span>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Senha redefinida
          </h1>
          <p className="text-sm text-muted-foreground">
            Sua nova senha já está valendo. Por segurança, encerramos as sessões
            abertas em outros dispositivos.
          </p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link to="/login">Entrar com a nova senha</Link>
        </Button>
      </div>
    )
  }

  if (invalidLink) {
    return (
      <div className="space-y-6">
        <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <TriangleAlert className="size-6" />
        </span>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Link inválido
          </h1>
          <p className="text-sm text-muted-foreground">
            {invalidLink} Os links valem por 30 minutos e só podem ser usados
            uma vez.
          </p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link to="/esqueci-senha">Pedir um novo link</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Crie uma nova senha
        </h1>
        <p className="text-sm text-muted-foreground">
          Depois de salvar, use a nova senha para entrar na Nummia.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <Field
          label="Nova senha"
          htmlFor="password"
          error={fieldErrors.password}
          hint="8+ caracteres, letras e números"
        >
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            autoFocus
            required
            aria-invalid={!!fieldErrors.password}
          />
        </Field>
        <Field
          label="Confirmar nova senha"
          htmlFor="confirm"
          error={fieldErrors.confirm}
        >
          <Input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={!!fieldErrors.confirm}
          />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? 'Salvando…' : 'Salvar nova senha'}
        </Button>
      </form>
    </div>
  )
}
