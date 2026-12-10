import {
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from '@tanstack/react-router'
import { AppHeader } from '#/components/layout/app-header'
import { AppSidebar } from '#/components/layout/app-sidebar'
import { mainNav, secondaryNav } from '#/components/layout/nav-items'
import { authStore } from '#/features/auth/auth-store'
import { UpgradeDialog } from '#/features/billing/upgrade-dialog'
import { usePageMeta } from '#/lib/seo'

export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    if (!authStore.isAuthenticated()) throw redirect({ to: '/login' })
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
