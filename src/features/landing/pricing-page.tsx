import { Check, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePageMeta } from '#/lib/seo'
import {
  Faq,
  FinalCta,
  Footer,
  Header,
  PRICING,
  Pricing,
  SectionHeading,
} from './landing-page'
import type { FaqItem } from './landing-page'
import { MotionProvider } from './motion'
import { Reveal } from './reveal'

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

type Cell = boolean | string

const COMPARISON: Array<{ group: string; rows: Array<[string, Cell, Cell]> }> =
  [
    {
      group: 'Organização',
      rows: [
        ['Receitas, despesas e transferências', 'Ilimitadas', 'Ilimitadas'],
        ['Categorias personalizadas', 'Ilimitadas', 'Ilimitadas'],
        [
          'Importar extrato do banco (OFX ou CSV)',
          `${PRICING.free.imports} por mês`,
          'Sem limite',
        ],
        ['Contas e cartões', `Até ${PRICING.free.accounts}`, 'Ilimitados'],
        [
          'Metas com aportes e resgates',
          `Até ${PRICING.free.goals}`,
          'Ilimitadas',
        ],
        ['Compras parceladas e fatura do cartão', true, true],
        ['Contas a pagar e a receber com calendário', true, true],
        ['Lançamentos recorrentes automáticos', true, true],
        ['Aporte automático nas metas', true, true],
        ['Exportar tudo em CSV', true, true],
      ],
    },
    {
      group: 'Família',
      rows: [
        [
          'Pessoas no mesmo orçamento',
          `Até ${PRICING.free.people}`,
          `Até ${PRICING.premium.people}`,
        ],
        ['Ver quem lançou cada gasto', true, true],
      ],
    },
    {
      group: 'Acompanhamento',
      rows: [
        ['Limites de gasto por categoria', true, true],
        ['Alertas antes de estourar o orçamento', true, true],
        ['Relatórios e evolução mês a mês', true, true],
        ['Notificações no app', true, true],
      ],
    },
    {
      group: 'Assistente',
      rows: [
        [
          'Perguntas sobre saldo, gastos e metas',
          `${PRICING.free.assistantQuestions} por mês`,
          'Sem limite',
        ],
      ],
    },
    {
      group: 'Conta e segurança',
      rows: [
        ['Sem conectar o banco nem informar senha bancária', true, true],
        ['Verificação em duas etapas', true, true],
        ['Exclusão da conta e dos dados quando quiser', true, true],
      ],
    },
  ]

const PRICING_FAQ: Array<FaqItem> = [
  {
    q: 'Preciso de cartão de crédito para começar?',
    a: 'Não. O plano Grátis não pede cartão nem dados de pagamento. Você só informa a forma de pagamento se decidir assinar o Premium.',
  },
  {
    q: 'Como funciona o teste grátis do Premium?',
    a: `Toda conta nova começa com ${PRICING.trialDays} dias de Premium, sem cartão. No fim, ela volta sozinha para o Grátis: nada é cobrado e nada do que você lançou é apagado. Contas, metas e pessoas acima do limite continuam lá; você só não consegue criar novas. Se assinar durante o teste, os dias que faltam não se perdem.`,
  },
  {
    q: 'Quais formas de pagamento são aceitas?',
    a: 'Pix, boleto ou cartão de crédito. Os pagamentos são processados pelo Asaas, instituição de pagamento parceira; o Nummia não recebe nem guarda números de cartão.',
  },
  {
    q: 'Qual a diferença entre o plano mensal e o anual?',
    a: `No mensal você paga ${brl(PRICING.monthly)} por mês. No anual paga ${brl(PRICING.yearly)} de uma vez, o que sai por ${brl(PRICING.yearly / 12)} por mês. Os recursos são os mesmos.`,
  },
  {
    q: 'Posso cancelar quando quiser?',
    a: 'Pode, a qualquer momento, na página Planos dentro do app. Não há multa nem fidelidade: o Premium continua ativo até o fim do período já pago e depois a conta volta ao plano Grátis, sem perder os dados.',
  },
  {
    q: 'E se eu me arrepender?',
    a: 'Nos primeiros 7 dias após a primeira contratação você pode desistir e receber o valor pago de volta, como prevê o Código de Defesa do Consumidor. É só pedir pelo e-mail de contato.',
  },
  {
    q: 'O preço pode mudar?',
    a: 'Qualquer reajuste é avisado com pelo menos 30 dias de antecedência e só vale a partir da renovação seguinte.',
  },
]

export function PricingPage() {
  usePageMeta({
    title: 'Preços e planos',
    description: `Use o Nummia grátis para sempre ou assine o Premium por ${brl(PRICING.monthly)}/mês (ou ${brl(PRICING.yearly)}/ano). Pix, boleto ou cartão, sem fidelidade e com 7 dias para desistir.`,
    path: '/precos',
  })

  return (
    <MotionProvider>
      <div className="min-h-svh bg-background text-foreground">
        <Header />
        <main>
          <section className="relative isolate overflow-hidden bg-sidebar pt-32 pb-40 text-center text-sidebar-foreground md:pt-40">
            <div
              aria-hidden="true"
              className="absolute -top-40 left-1/2 -z-10 size-[40rem] -translate-x-1/2 rounded-full bg-sidebar-primary/25 blur-[120px]"
            />
            <div className="mx-auto max-w-3xl px-4 md:px-6">
              <Reveal>
                <p className="text-sm font-semibold tracking-wide text-sidebar-primary uppercase">
                  Preços
                </p>
                <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                  Comece grátis. Evolua quando quiser.
                </h1>
                <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-sidebar-muted">
                  O plano Grátis já serve para duas pessoas cuidarem das contas
                  juntas. O Premium tira os limites e leva até{' '}
                  {PRICING.premium.people} pessoas, e toda conta nova começa com{' '}
                  {PRICING.trialDays} dias dele, sem cartão.
                </p>
              </Reveal>
            </div>
          </section>

          <div className="-mt-28">
            <Pricing standalone />
          </div>

          <Comparison />
          <Faq items={PRICING_FAQ} title="Dúvidas sobre planos e pagamento" />
          <FinalCta />
        </main>
        <Footer />
      </div>
    </MotionProvider>
  )
}

function Comparison() {
  return (
    <section className="border-y bg-muted/40 py-24 md:py-32">
      <div className="mx-auto max-w-4xl px-4 md:px-6">
        <SectionHeading eyebrow="Comparação" title="O que vem em cada plano" />
        <Reveal className="mt-12 overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[32rem] text-sm">
            <caption className="sr-only">
              Comparação entre os planos Grátis e Premium
            </caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className="p-4 text-left font-medium">
                  Recurso
                </th>
                <th scope="col" className="w-32 p-4 font-semibold">
                  Grátis
                </th>
                <th scope="col" className="w-32 p-4 font-semibold text-primary">
                  Premium
                </th>
              </tr>
            </thead>
            {COMPARISON.map(({ group, rows }) => (
              <tbody key={group}>
                <tr className="bg-muted/50">
                  <th
                    scope="colgroup"
                    colSpan={3}
                    className="px-4 py-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                  >
                    {group}
                  </th>
                </tr>
                {rows.map(([label, free, premium]) => (
                  <tr key={label} className="border-t">
                    <th scope="row" className="p-4 text-left font-normal">
                      {label}
                    </th>
                    <CellValue value={free} />
                    <CellValue value={premium} />
                  </tr>
                ))}
              </tbody>
            ))}
            <tfoot>
              <tr className="border-t">
                <th scope="row" className="p-4 text-left font-medium">
                  Preço
                </th>
                <td className="p-4 text-center font-semibold">R$ 0</td>
                <td className="p-4 text-center font-semibold">
                  {brl(PRICING.monthly)}/mês
                  <span className="block text-xs font-normal text-muted-foreground">
                    ou {brl(PRICING.yearly)}/ano
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </Reveal>
      </div>
    </section>
  )
}

function CellValue({ value }: { value: Cell }): ReactNode {
  return (
    <td className="p-4 text-center">
      {value === true ? (
        <Check className="mx-auto size-4 text-primary" aria-label="Incluído" />
      ) : value === false ? (
        <Minus
          className="mx-auto size-4 text-muted-foreground"
          aria-label="Não incluído"
        />
      ) : (
        value
      )}
    </td>
  )
}
