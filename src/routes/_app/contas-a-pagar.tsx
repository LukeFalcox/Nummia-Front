import { createFileRoute, redirect } from '@tanstack/react-router'

/** Endereço antigo, ainda usado pelas notificações e por atalhos salvos no celular. */
export const Route = createFileRoute('/_app/contas-a-pagar')({
  beforeLoad: () => {
    throw redirect({
      to: '/contas',
      search: { aba: 'a-pagar' },
      replace: true,
    })
  },
})
