import {
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { AppHeader } from '#/components/layout/app-header'
import { AppSidebar } from '#/components/layout/app-sidebar'
import { mainNav, secondaryNav } from '#/components/layout/nav-items'
import { authStore } from '#/features/auth/auth-store'
import { UpgradeDialog } from '#/features/billing/upgrade-dialog'
import {
  savePendingInvite,
  takePendingInvite,
} from '#/features/household/pending-invite'
import { hasSharedStatement } from '#/features/import/shared-statement'
import { usePageMeta } from '#/lib/seo'

import { savePendingLink, takePendingLink } from '#/features/auth/pending-link'

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    if (!authStore.isAuthenticated()) {
      // Convite da conta família aberto sem login: volta a ele depois de entrar.
      if (location.pathname.startsWith('/convite/'))
        savePendingInvite(location.pathname)
      // Link do resumo mensal ou do lembrete da B3: volta à tela depois de entrar.
      savePendingLink(location.href)
      throw redirect({
        to: location.pathname.startsWith('/convite/') ? '/cadastro' : '/login',
      })
    }
    try {
      await authStore.ensureUser()
    } catch {
      // Sem conexão com a API ou sessão inválida: o api.ts já tratou o 401.
      if (!authStore.isAuthenticated()) throw redirect({ to: '/login' })
    }
  },
  component: AppLayout,
})

function AppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const navigate = useNavigate()
  useEffect(() => {
    const invite = takePendingInvite()
    const link = takePendingLink()
    if (invite && invite !== pathname) void navigate({ to: invite })
    else if (link) void navigate(link)
    // Extrato compartilhado antes do login: continua a importação depois de entrar.
    else if (pathname !== '/movimentacoes')
      void hasSharedStatement().then((shared) => {
        if (shared) void navigate({ to: '/movimentacoes' })
      })
    // só ao entrar na área logada
  }, [])
  const page = [...mainNav, ...secondaryNav].find(
    (item) => item.to === pathname,
  )
  // Área logada: título da aba pela página atual e fora dos buscadores.
  usePageMeta({ title: page?.label, noindex: true })

  return (
    <div className="flex min-h-svh">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
      <UpgradeDialog />
    </div>
  )
}
