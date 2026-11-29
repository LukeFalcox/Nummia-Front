import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { MailCheck } from 'lucide-react'
import { apiErrorMessage, apiFieldErrors, authApi } from '#/api/api'
import { MOCK_RESET_TOKEN } from '#/api/mock/adapter'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useTurnstile } from '#/features/auth/use-turnstile'
import { env } from '#/lib/env'

export const Route = createFileRoute('/_auth/esqueci-senha')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)

  if (sentTo) {
    return (
      <div className="space-y-6">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-6" />
        </span>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Verifique seu e-mail
          </h1>
          <p className="text-sm text-muted-foreground">
            Se existir uma conta com <strong>{sentTo}</strong>, enviamos um link
            para criar uma nova senha. Ele vale por 30 minutos.
          </p>
          <p className="text-sm text-muted-foreground">
            Não chegou? Confira a caixa de spam ou tente de novo em um minuto.
          </p>
        </div>
        {env.useMocks && (
          <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            Modo demonstração: nenhum e-mail é enviado.{' '}
            <Link
              to="/redefinir-senha"
              search={{ token: MOCK_RESET_TOKEN }}
              className="font-medium text-primary hover:underline"
            >
              Abrir o link de exemplo
            </Link>
          </p>
        )}
        <div className="grid gap-2">
          <Button variant="outline" onClick={() => setSentTo(null)}>
            Usar outro e-mail
          </Button>
          <Button asChild variant="ghost">
            <Link to="/login">Voltar para o login</Link>
          </Button>
        </div>
      </div>
    )
  }

  return <ForgotPasswordForm onSent={setSentTo} />
}

/** Componente próprio para o widget anti-robô ser recriado ao voltar ao formulário. */
function ForgotPasswordForm({ onSent }: { onSent: (email: string) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const captcha = useTurnstile('forgot-password')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!captcha.ready) return
    const email = String(new FormData(event.currentTarget).get('email')).trim()
    setError(null)
    setFieldErrors({})
    if (!email) {
      setFieldErrors({ email: 'Informe seu e-mail.' })
      return
    }
    setSubmitting(true)
    try {
      await authApi.forgotPassword({ email }, captcha.token)
      onSent(email)
    } catch (err) {
      captcha.reset()
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Esqueceu sua senha?
        </h1>
        <p className="text-sm text-muted-foreground">
          Informe o e-mail da sua conta e enviaremos um link para você criar uma
          nova senha.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <Field label="E-mail" htmlFor="email" error={fieldErrors.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            placeholder="voce@exemplo.com"
            aria-invalid={!!fieldErrors.email}
          />
        </Field>
        {captcha.widget}
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={submitting || !captcha.ready}>
          {submitting ? 'Enviando…' : 'Enviar link'}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Lembrou a senha?{' '}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  )
}
