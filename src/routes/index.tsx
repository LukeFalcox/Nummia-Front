import { createFileRoute, redirect } from '@tanstack/react-router'
import { authStore } from '#/features/auth/auth-store'
import { LandingPage } from '#/features/landing/landing-page'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    // Quem já está logado vai direto para o painel; os demais veem a página de vendas.
    if (authStore.isAuthenticated()) throw redirect({ to: '/dashboard' })
  },
  component: LandingPage,
})
