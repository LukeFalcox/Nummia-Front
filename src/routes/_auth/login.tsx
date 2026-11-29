import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { apiErrorMessage, apiErrorStatus, apiFieldErrors } from '#/api/api'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { authStore } from '#/features/auth/auth-store'
import { useTurnstile } from '#/features/auth/use-turnstile'
import { env } from '#/lib/env'

export const Route = createFileRoute('/_auth/login')({
  component: LoginPage,
})

function LoginPage() {
  const [challenge, setChallenge] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (challenge) {
    return (
      <TwoFactorStep
        challengeToken={challenge}
        onBack={(message) => {
          setNotice(message ?? null)
          setChallenge(null)
        }}
      />
    )
  }
  return (
    <PasswordStep
      notice={notice}
      onTwoFactorRequired={(token) => {
        setNotice(null)
        setChallenge(token)
      }}
    />
  )
}

function PasswordStep({
  notice,
  onTwoFactorRequired,
}: {
  notice: string | null
  onTwoFactorRequired: (challengeToken: string) => void
}) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(notice)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const captcha = useTurnstile('login')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!captcha.ready) return
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      const challenge = await authStore.login(
        {
          email: String(form.get('email')).trim(),
          password: String(form.get('password')),
        },
        captcha.token,
      )
      if (challenge) {
        onTwoFactorRequired(challenge.challengeToken)
        return
      }
      await navigate({ to: '/dashboard' })
    } catch (err) {
      // O token do Turnstile vale uma vez: gera outro para a próxima tentativa.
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
          Bem-vindo de volta
        </h1>
        <p className="text-sm text-muted-foreground">
          Entre com seu e-mail e senha para acessar sua conta.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <Field label="E-mail" htmlFor="email" error={fieldErrors.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="voce@exemplo.com"
            aria-invalid={!!fieldErrors.email}
          />
        </Field>
        <Field label="Senha" htmlFor="password" error={fieldErrors.password}>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={!!fieldErrors.password}
          />
        </Field>
        <Link
          to="/esqueci-senha"
          className="-mt-2 justify-self-end text-xs font-medium text-primary hover:underline"
        >
          Esqueci minha senha
        </Link>
        {captcha.widget}
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={submitting || !captcha.ready}>
          {submitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      {env.useMocks && (
        <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          Modo demonstração (sem back-end): use qualquer e-mail e uma senha com
          8 ou mais caracteres.
        </p>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{' '}
        <Link
          to="/cadastro"
          className="font-medium text-primary hover:underline"
        >
          Criar conta
        </Link>
      </p>
    </div>
  )
}

/** Mensagem da API quando o desafio expirou ou teve códigos errados demais. */
const EXPIRED_PREFIX = 'A verificação expirou'

function TwoFactorStep({
  challengeToken,
  onBack,
}: {
  challengeToken: string
  onBack: (message?: string) => void
}) {
  const navigate = useNavigate()
  const [useRecovery, setUseRecovery] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formEl = event.currentTarget
    const code = String(new FormData(formEl).get('code')).trim()
    if (!code) {
      setError(
        useRecovery
          ? 'Informe um código de recuperação.'
          : 'Informe o código de 6 dígitos.',
      )
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await authStore.completeTwoFactor(challengeToken, code)
      await navigate({ to: '/dashboard' })
    } catch (err) {
      const message = apiErrorMessage(err)
      if (apiErrorStatus(err) === 401 && message.startsWith(EXPIRED_PREFIX)) {
        onBack(message)
        return
      }
      setError(message)
      formEl.reset()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <ShieldCheck className="size-6" />
      </span>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Verificação em duas etapas
        </h1>
        <p className="text-sm text-muted-foreground">
          {useRecovery
            ? 'Digite um dos códigos de recuperação que você guardou ao ativar a verificação. Cada código só pode ser usado uma vez.'
            : 'Abra o app autenticador no celular e digite o código de 6 dígitos da Nummia.'}
        </p>
      </div>
      <form
        key={useRecovery ? 'recovery' : 'totp'}
        onSubmit={handleSubmit}
        className="grid gap-4"
        noValidate
      >
        {useRecovery ? (
          <Field label="Código de recuperação" htmlFor="code">
            <Input
              id="code"
              name="code"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="xxxxx-xxxxx"
              maxLength={11}
            />
          </Field>
        ) : (
          <Field label="Código do app" htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              autoFocus
              placeholder="000000"
              maxLength={6}
              className="text-center font-mono text-lg tracking-[0.4em]"
            />
          </Field>
        )}
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? 'Verificando…' : 'Verificar'}
        </Button>
      </form>
      <div className="grid gap-2 text-center text-sm">
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={() => {
            setError(null)
            setUseRecovery((v) => !v)
          }}
        >
          {useRecovery
            ? 'Usar o código do app autenticador'
            : 'Não tem acesso ao celular? Usar código de recuperação'}
        </button>
        <button
          type="button"
          className="text-muted-foreground hover:underline"
          onClick={() => onBack()}
        >
          Voltar para o login
        </button>
      </div>
    </div>
  )
}
