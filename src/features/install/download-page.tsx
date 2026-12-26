import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, Download } from 'lucide-react'
import { LogoMark } from '#/components/brand/logo'
import { Button } from '#/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { Faq, Footer, Header } from '#/features/landing/landing-page'
import type { FaqItem } from '#/features/landing/landing-page'
import { MotionProvider } from '#/features/landing/motion'
import { usePageMeta } from '#/lib/seo'
import {
  detectPlatform,
  isInAppBrowser,
  promptInstall,
  useInstall,
} from './install-app'
import type { Platform } from './install-app'

const GUIDES: Array<{
  platform: Platform
  label: string
  steps: Array<string>
}> = [
  {
    platform: 'android',
    label: 'Android',
    steps: [
      'Abra nummia.app.br no Chrome.',
      'Toque nos três pontinhos, no canto de cima.',
      'Toque em “Adicionar à tela inicial” ou “Instalar app” e confirme.',
    ],
  },
  {
    platform: 'ios',
    label: 'iPhone',
    steps: [
      'Abra nummia.app.br no Safari.',
      'Toque em Compartilhar (o quadrado com a seta para cima). Se ele não aparecer, toque antes nos três pontinhos.',
      'Role a lista, toque em “Adicionar à Tela de Início” e depois em “Adicionar”.',
    ],
  },
  {
    platform: 'desktop',
    label: 'Computador',
    steps: [
      'Abra nummia.app.br no Chrome ou no Edge.',
      'Clique no ícone de instalar, no fim da barra de endereço.',
      'Confirme em “Instalar”. O Nummia passa a abrir em janela própria.',
    ],
  },
]

const INSTALL_FAQ: Array<FaqItem> = [
  {
    q: 'Está na Play Store ou na App Store?',
    a: 'Ainda não. A instalação é feita direto pelo site, em poucos toques.',
  },
  {
    q: 'Preciso atualizar o aplicativo?',
    a: 'Não. Ele abre sempre na versão mais recente.',
  },
  {
    q: 'Funciona sem internet?',
    a: 'Não. Os seus dados ficam guardados na sua conta, então é preciso estar conectado para ver e lançar.',
  },
  {
    q: 'Já uso o Nummia no navegador. Perco alguma coisa?',
    a: 'Não. É a mesma conta, com os mesmos dados. No iPhone pode ser preciso entrar de novo na primeira vez que abrir o app.',
  },
  {
    q: 'Dá para mandar o extrato do banco direto para o app?',
    a: 'No Android, sim. No app do banco, exporte o extrato em OFX ou CSV, toque em Compartilhar e escolha o Nummia. Você só confere os lançamentos antes de confirmar. No iPhone, envie o arquivo em Movimentações, no botão Importar extrato.',
  },
  {
    q: 'Recebo notificações no celular?',
    a: 'Sim, se você ativar em Configurações, em Notificações neste aparelho. Chegam avisos de contas a vencer, limites e metas, mesmo com o app fechado. No iPhone é preciso instalar o app antes.',
  },
  {
    q: 'Como desinstalo?',
    a: 'Do mesmo jeito que qualquer aplicativo do aparelho. A sua conta e os seus dados continuam guardados.',
  },
]

export function DownloadPage() {
  usePageMeta({
    title: 'Baixe o app',
    description:
      'Instale o Nummia no Android, no iPhone ou no computador, direto pelo site. Grátis, em poucos toques.',
    path: '/baixar',
  })
  const { canPrompt, installed } = useInstall()
  const [platform] = useState(detectPlatform)

  return (
    <MotionProvider>
      <div className="min-h-svh bg-background text-foreground">
        <Header />
        <main>
          <section className="bg-sidebar px-4 pt-32 pb-20 text-center text-sidebar-foreground md:pt-40">
            <LogoMark className="mx-auto size-20" />
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Baixe o app do Nummia
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-sidebar-muted">
              Instale direto pelo site, no Android, no iPhone ou no computador.
              É grátis e abre em tela cheia, sem a barra do navegador.
            </p>
            {installed ? (
              <div className="mt-8 flex flex-col items-center gap-4">
                <p className="inline-flex items-center gap-2 font-medium text-white">
                  <CheckCircle2 className="size-5 text-sidebar-primary" />O app
                  já está instalado neste aparelho.
                </p>
                <Button
                  asChild
                  className="bg-sidebar-primary text-sidebar hover:bg-sidebar-primary/90"
                >
                  <Link to="/dashboard">Abrir o Nummia</Link>
                </Button>
              </div>
            ) : (
              canPrompt && (
                <Button
                  size="lg"
                  className="mt-8 bg-sidebar-primary text-sidebar hover:bg-sidebar-primary/90"
                  onClick={() => void promptInstall()}
                >
                  <Download /> Instalar agora
                </Button>
              )
            )}
          </section>

          <section className="mx-auto max-w-2xl px-4 pt-16 md:px-6">
            {isInAppBrowser() && (
              <p
                role="status"
                className="mb-8 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm"
              >
                Você abriu este link dentro de uma rede social, e daqui não dá
                para instalar. Toque no menu da tela e escolha abrir no
                navegador.
              </p>
            )}
            <h2 className="text-center text-2xl font-semibold tracking-tight">
              Como instalar
            </h2>
            <Tabs defaultValue={platform} className="mt-8 items-center gap-6">
              <TabsList className="h-11">
                {GUIDES.map((guide) => (
                  <TabsTrigger key={guide.platform} value={guide.platform}>
                    {guide.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {GUIDES.map((guide) => (
                <TabsContent
                  key={guide.platform}
                  value={guide.platform}
                  className="w-full"
                >
                  <ol className="divide-y rounded-2xl border bg-card">
                    {guide.steps.map((step, i) => (
                      <li key={step} className="flex items-start gap-4 p-5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          {i + 1}
                        </span>
                        <span className="pt-0.5 leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </TabsContent>
              ))}
            </Tabs>
          </section>

          <Faq items={INSTALL_FAQ} title="Dúvidas sobre o app" />
        </main>
        <Footer />
      </div>
    </MotionProvider>
  )
}
