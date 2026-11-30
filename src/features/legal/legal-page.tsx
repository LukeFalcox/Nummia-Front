import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '#/components/brand/logo'
import { LEGAL } from './legal-info'

export interface LegalSection {
  id: string
  title: string
  content: ReactNode
}

interface LegalPageProps {
  title: string
  intro: ReactNode
  sections: Array<LegalSection>
}

/** Página pública de documento legal (Termos, Privacidade), com sumário. */
export function LegalPage({ title, intro, sections }: LegalPageProps) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 md:px-6">
          <Link to="/" aria-label="Ir para o início">
            <Logo />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 md:px-6 md:py-14">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Última atualização: {LEGAL.lastUpdated}
        </p>
        <div className="mt-6 space-y-3 leading-relaxed text-muted-foreground">
          {intro}
        </div>

        <nav
          aria-label="Sumário"
          className="mt-8 rounded-lg border bg-muted/40 p-4 text-sm"
        >
          <p className="mb-2 font-medium">Sumário</p>
          <ol className="grid gap-1 sm:grid-cols-2">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-muted-foreground hover:text-primary hover:underline"
                >
                  {index + 1}. {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-6 space-y-3"
            >
              <h2 className="text-xl font-semibold tracking-tight">
                {index + 1}. {section.title}
              </h2>
              <div className="space-y-3 leading-relaxed text-muted-foreground [&_a]:text-primary [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground [&_ul]:space-y-1.5">
                {section.content}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-14 border-t pt-6 text-sm text-muted-foreground">
          <LegalLinks />
          <p className="mt-2">
            Dúvidas? Escreva para{' '}
            <a
              href={`mailto:${LEGAL.contactEmail}`}
              className="text-primary hover:underline"
            >
              {LEGAL.contactEmail}
            </a>
            .
          </p>
        </footer>
      </main>
    </div>
  )
}

/** Links para os documentos legais (rodapés e cadastro). */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <p className={className}>
      <Link to="/termos" className="hover:text-foreground hover:underline">
        Termos de Uso
      </Link>
      <span aria-hidden="true"> · </span>
      <Link to="/privacidade" className="hover:text-foreground hover:underline">
        Política de Privacidade
      </Link>
    </p>
  )
}

export function Mail() {
  return <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
}
