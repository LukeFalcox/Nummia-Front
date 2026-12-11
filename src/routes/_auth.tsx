import { useEffect } from 'react'
import {
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from '@tanstack/react-router'
import { Bot, Loader2, PieChart, ShieldCheck } from 'lucide-react'
import { useServerWaking, wakeServer } from '#/api/server-wakeup'
import { Logo } from '#/components/brand/logo'
import { authStore } from '#/features/auth/auth-store'
import { hasPendingInvite } from '#/features/household/pending-invite'
import { LegalLinks } from '#/features/legal/legal-page'
import { usePageMeta } from '#/lib/seo'

export const Route = createFileRoute('/_auth')({
  beforeLoad: () => {
    if (authStore.isAuthenticated()) throw redirect({ to: '/dashboard' })
  },
  component: AuthLayout,
})

const PAGES: Record<
  string,
  { title: string; description?: string; noindex?: boolean } | undefined
> = {
  '/login': {
    title: 'Entrar',
    description:
      'Entre na sua conta do Nummia para acompanhar contas, gastos, limites e metas.',
  },
  '/cadastro': {
    title: 'Criar conta grátis',
    description:
      'Crie sua conta grátis no Nummia e organize contas, cartões, gastos e metas em um só lugar, sem conectar o banco.',
  },
  '/esqueci-senha': { title: 'Recuperar senha', noindex: true },
  '/redefinir-senha': { title: 'Redefinir senha', noindex: true },
}

const highlights = [
  {
    icon: PieChart,
    title: 'Tudo em um só lugar',
    text: 'Contas, cartões, receitas e despesas organizados por categoria.',
  },
  {
    icon: Bot,
    title: 'Assistente financeiro',
    text: 'Pergunte sobre seu saldo, gastos e metas e receba a resposta na hora.',
  },
  {
    icon: ShieldCheck,
    title: 'Seus dados protegidos',
    text: 'Segurança e privacidade pensadas desde o início, em linha com a LGPD.',
  },
]

function AuthLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const page = PAGES[pathname]
  usePageMeta({ ...page, path: page?.noindex ? undefined : pathname })
  // Acorda a API enquanto a pessoa preenche o formulário (cold start do Render).
  useEffect(() => {
    void wakeServer()
  }, [])

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col p-6 md:p-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            {hasPendingInvite() &&
              (pathname === '/login' || pathname === '/cadastro') && (
                <p className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                  Você recebeu um convite para a conta família.{' '}
                  {pathname === '/cadastro'
                    ? 'Crie sua conta com o e-mail que recebeu o convite (ou entre, se já tiver uma).'
                    : 'Entre com o e-mail que recebeu o convite.'}
                </p>
              )}
            <Outlet />
            <ServerWakeNotice />
          </div>
        </div>
        <LegalLinks className="text-center text-xs text-muted-foreground" />
      </div>
      <div className="relative hidden overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex lg:flex-col lg:justify-center">
        <div className="absolute -top-32 -right-32 size-96 rounded-full bg-sidebar-primary/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-chart-2/20 blur-3xl" />
        <div className="relative max-w-md space-y-8">
          <h2 className="text-3xl font-semibold tracking-tight">
            Entenda, organize e melhore sua vida financeira.
          </h2>
          <ul className="space-y-6">
            {highlights.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-primary">
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-sidebar-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

/** Aviso mostrado enquanto a API demora para acordar. */
function ServerWakeNotice() {
  const waking = useServerWaking()
  if (!waking) return null
  return (
    <p
      role="status"
      className="mt-4 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground"
    >
      <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
      <span>
        Conectando ao servidor. Na primeira visita isso pode levar até um
        minuto; não feche a página.
      </span>
    </p>
  )
}
