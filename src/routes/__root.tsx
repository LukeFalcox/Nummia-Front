import { useEffect } from 'react'
import { Link, Outlet, createRootRoute } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { Button } from '#/components/ui/button'
import { reportError } from '#/lib/monitoring'
import { usePageMeta } from '#/lib/seo'

import '@fontsource-variable/inter/wght.css'
import '../styles.css'

export const Route = createRootRoute({
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
})

function RootComponent() {
  return (
    <>
      <Outlet />
      {import.meta.env.DEV && (
        <TanStackDevtools
          config={{ position: 'bottom-right' }}
          plugins={[
            {
              name: 'TanStack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
      )}
    </>
  )
}

function NotFound() {
  usePageMeta({ title: 'Página não encontrada', noindex: true })

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-semibold text-primary">404</p>
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <p className="text-muted-foreground">
        O endereço acessado não existe ou foi movido.
      </p>
      <Button asChild className="mt-2">
        <Link to="/">Voltar ao início</Link>
      </Button>
    </div>
  )
}

declare global {
  interface Window {
    /** Definida no index.html. */
    nummiaRecover?: () => Promise<void>
  }
}

/** O arquivo da página não carregou (mensagens do Chrome, do Firefox e do Safari). */
function isLoadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|importing a module script failed|module script|unable to preload css/i.test(
      error.message,
    )
  )
}

function RootError({ error, reset }: ErrorComponentProps) {
  usePageMeta({ title: 'Algo deu errado', noindex: true })

  // O router segura o erro para mostrar esta tela; avisa o Sentry aqui.
  useEffect(() => {
    reportError(error)
    if (isLoadError(error)) void window.nummiaRecover?.()
  }, [error])

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="text-muted-foreground">
        Já fomos avisados do problema. Tente de novo em instantes.
      </p>
      <div className="mt-2 flex gap-2">
        <Button onClick={reset}>Tentar de novo</Button>
        <Button asChild variant="outline">
          <Link to="/">Voltar ao início</Link>
        </Button>
      </div>
    </div>
  )
}
