import { Link, useNavigate } from '@tanstack/react-router'
import { Reveal } from '#/features/landing/reveal'
import { setPendingFile } from './pending-file'
import { StatementDrop } from './statement-drop'

/** Convite do Raio-X na página inicial. O resultado abre em /raio-x. */
export function XraySection() {
  const navigate = useNavigate()
  return (
    <section id="raio-x" className="scroll-mt-16 border-b py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:px-6 lg:grid-cols-2">
        <Reveal>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Veja para onde foi o seu dinheiro, antes de criar conta
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            O Raio-X lê o extrato do seu banco e mostra na hora os gastos por
            categoria, as assinaturas esquecidas e quanto os pequenos gastos
            somam em um ano.
          </p>
          <p className="mt-6 text-sm text-muted-foreground">
            Sem um extrato à mão?{' '}
            <Link
              to="/raio-x"
              search={{ exemplo: true }}
              className="font-medium text-primary hover:underline"
            >
              Veja um exemplo
            </Link>
          </p>
        </Reveal>
        <Reveal delay={120}>
          <StatementDrop
            onFile={(file) => {
              setPendingFile(file)
              void navigate({ to: '/raio-x' })
            }}
          />
        </Reveal>
      </div>
    </section>
  )
}
