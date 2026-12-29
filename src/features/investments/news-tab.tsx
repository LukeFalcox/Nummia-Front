import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { BellRing, Check, ExternalLink } from 'lucide-react'
import { apiErrorMessage, newsApi } from '#/api/api'
import type {
  InvestmentNews,
  InvestmentVideo,
  InvestmentVideos,
  NewsTopic,
} from '#/api/types'
import { FormError } from '#/components/form'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent } from '#/components/ui/card'
import { Label } from '#/components/ui/label'
import { Skeleton } from '#/components/ui/skeleton'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { useAuth } from '#/features/auth/auth-store'
import { pushState } from '#/features/push/push'
import { useAsync } from '#/hooks/use-async'
import { formatRelativeTime } from '#/lib/utils'

const TOPICS: Array<{ value: NewsTopic; label: string }> = [
  { value: 'FII', label: 'FIIs' },
  { value: 'TREASURY', label: 'Tesouro Direto' },
  { value: 'FIXED_INCOME', label: 'Renda fixa' },
  { value: 'STOCKS', label: 'Ações' },
  { value: 'RATES', label: 'Juros e inflação' },
]
const TOPIC_LABEL = Object.fromEntries(TOPICS.map((t) => [t.value, t.label]))

/** Aviso diário: começa desligado e vale só para quem liga. */
function AlertsCard() {
  const { user } = useAuth()
  const { data: enabled, error, reload } = useAsync(newsApi.alerts)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function change(next: boolean) {
    setBusy(true)
    setFailure(null)
    try {
      await newsApi.setAlerts(next)
      await reload()
    } catch (err) {
      setFailure(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const settings = (
    <Link
      to="/configuracoes"
      className="font-medium text-primary hover:underline"
    >
      Configurações
    </Link>
  )
  const device = user && pushState(user.id)

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <BellRing className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <Label htmlFor="news-alerts">Receber nas notificações</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Um aviso por dia, por volta do meio-dia, com até três manchetes.
            </p>
          </div>
          <Switch
            id="news-alerts"
            checked={enabled ?? false}
            disabled={busy || enabled === undefined}
            onCheckedChange={(next) => void change(next)}
          />
        </div>
        {enabled && user && !user.notificationsEnabled ? (
          <p className="text-sm">
            As notificações do Nummia estão desligadas. Ligue em {settings} para
            receber o aviso.
          </p>
        ) : (
          enabled &&
          (device === 'off' || device === 'needs-install') && (
            <p className="text-sm">
              O aviso chega no sino do Nummia. Para receber também na tela deste
              aparelho, ative as notificações em {settings}.
            </p>
          )
        )}
        <FormError
          message={failure ?? (error ? apiErrorMessage(error) : null)}
        />
      </CardContent>
    </Card>
  )
}

function NewsRow({ news }: { news: InvestmentNews }) {
  return (
    <li>
      <a
        href={news.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-start gap-3 rounded-md py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium break-words group-hover:underline">
            {news.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <Badge variant="secondary">{TOPIC_LABEL[news.topic]}</Badge>
            {news.cited && news.cited.length > 0 && (
              <Badge>Na sua carteira: {news.cited.join(', ')}</Badge>
            )}
            <span>{news.source}</span>
            <time dateTime={news.publishedAt}>
              {formatRelativeTime(news.publishedAt)}
            </time>
          </div>
        </div>
        <ExternalLink
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          aria-label="Abre no site do veículo"
        />
      </a>
    </li>
  )
}

function NewsList({ topic, mine }: { topic?: NewsTopic; mine: boolean }) {
  const [items, setItems] = useState<Array<InvestmentNews> | null>(null)
  const [nextPage, setNextPage] = useState<number | null>(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const mounted = useRef(true)

  async function load(page: number) {
    setBusy(true)
    setError(null)
    try {
      const result = await newsApi.list(topic, mine, page)
      if (!mounted.current) return
      // Uma notícia nova empurra as outras: a página seguinte pode repetir alguma.
      setItems((old) => {
        const seen = new Set(old?.map((n) => n.id))
        return [
          ...(old ?? []),
          ...result.content.filter((n) => !seen.has(n.id)),
        ]
      })
      setNextPage(result.last ? null : page + 1)
    } catch (err) {
      if (mounted.current) setError(err)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  useEffect(() => {
    mounted.current = true
    setItems(null)
    void load(0)
    return () => {
      mounted.current = false
    }
  }, [])

  if (!items)
    return error ? (
      <ErrorState error={error} onRetry={() => void load(0)} />
    ) : (
      <Skeleton className="h-64 rounded-xl" />
    )
  if (items.length === 0)
    return mine ? (
      <EmptyState
        title="Nenhuma notícia dos seus investimentos"
        description="Este filtro usa o que está em Minha carteira. Cadastre ou importe seus investimentos por lá, ou escolha outro assunto."
      />
    ) : (
      <EmptyState
        title="Nenhuma notícia por aqui ainda"
        description="A busca roda ao longo do dia. Volte mais tarde ou escolha outro assunto."
      />
    )
  return (
    <Card>
      <CardContent>
        <ul className="divide-y">
          {items.map((n) => (
            <NewsRow key={n.id} news={n} />
          ))}
        </ul>
        {nextPage !== null && (
          <Button
            variant="outline"
            className="mt-4 w-full"
            disabled={busy}
            onClick={() => void load(nextPage)}
          >
            {busy ? 'Carregando…' : 'Ver mais notícias'}
          </Button>
        )}
        <FormError message={error ? apiErrorMessage(error) : null} />
      </CardContent>
    </Card>
  )
}

function VideoRow({
  video,
  channel,
}: {
  video: InvestmentVideo
  channel: string
}) {
  return (
    <li>
      <a
        href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-start gap-3 rounded-md py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <img
          src={`https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/mqdefault.jpg`}
          alt=""
          width={320}
          height={180}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-video h-auto w-28 shrink-0 rounded-md bg-muted object-cover sm:w-40"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 text-sm font-medium break-words group-hover:underline">
            {video.title}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{channel}</span>
            <time dateTime={video.publishedAt}>
              {formatRelativeTime(video.publishedAt)}
            </time>
          </div>
        </div>
        <ExternalLink
          className="mt-0.5 size-4 shrink-0 text-muted-foreground max-sm:hidden"
          aria-label="Abre no YouTube"
        />
      </a>
    </li>
  )
}

const VIDEOS_STEP = 20

/** Últimos vídeos dos canais; cada pessoa escolhe quais quer ver. */
function VideoList({ data }: { data: InvestmentVideos }) {
  const [hidden, setHidden] = useState(
    () => new Set(data.channels.filter((c) => c.hidden).map((c) => c.id)),
  )
  const [limit, setLimit] = useState(VIDEOS_STEP)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const names = new Map(data.channels.map((c) => [c.id, c.name]))
  const videos = data.videos.filter((v) => !hidden.has(v.channel))

  async function toggle(id: string) {
    const next = new Set(hidden)
    if (!next.delete(id)) next.add(id)
    setHidden(next)
    setBusy(true)
    setFailure(null)
    try {
      await newsApi.hideChannels([...next])
    } catch (err) {
      setHidden(hidden)
      setFailure(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="space-y-2">
        <p id="video-channels" className="text-sm text-muted-foreground">
          Toque em um canal para mostrar ou esconder.
        </p>
        <div
          role="group"
          aria-labelledby="video-channels"
          className="flex flex-wrap gap-2"
        >
          {data.channels.map((c) => {
            const shown = !hidden.has(c.id)
            return (
              <Button
                key={c.id}
                size="sm"
                variant={shown ? 'secondary' : 'outline'}
                aria-pressed={shown}
                disabled={busy}
                onClick={() => void toggle(c.id)}
              >
                {shown && <Check className="size-4" />}
                {c.name}
              </Button>
            )
          })}
        </div>
        <FormError message={failure} />
      </div>
      {videos.length === 0 ? (
        <EmptyState
          title="Nenhum vídeo por aqui"
          description="Aparecem os vídeos dos últimos 30 dias. Escolha outros canais ou volte mais tarde."
        />
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {videos.slice(0, limit).map((v) => (
                <VideoRow
                  key={v.id}
                  video={v}
                  channel={names.get(v.channel) ?? ''}
                />
              ))}
            </ul>
            {videos.length > limit && (
              <Button
                variant="outline"
                className="mt-4 w-full"
                onClick={() => setLimit(limit + VIDEOS_STEP)}
              >
                Ver mais vídeos
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Vídeos do YouTube. São a opinião de cada canal, não recomendação de
        investimento. O Nummia não tem vínculo com os canais.
      </p>
    </>
  )
}

type View = 'todas' | 'minhas' | 'videos'

/** Subaba "Notícias" de Investimentos: manchetes e vídeos com link; o conteúdo fica no site de origem. */
export function NewsTab() {
  const [view, setView] = useState<View>('todas')
  const [topic, setTopic] = useState<NewsTopic | 'ALL'>('ALL')
  const { data: videos } = useAsync(newsApi.videos)
  const mine = view === 'minhas'
  return (
    <div className="grid grid-cols-1 gap-4">
      <AlertsCard />
      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <TabsList>
          <TabsTrigger value="todas">Gerais</TabsTrigger>
          <TabsTrigger value="minhas">Meus investimentos</TabsTrigger>
          {videos?.available && (
            <TabsTrigger value="videos">Vídeos</TabsTrigger>
          )}
        </TabsList>
      </Tabs>
      {view === 'videos' && videos ? (
        <VideoList data={videos} />
      ) : (
        <>
          <div
            role="group"
            aria-label="Assunto"
            className="flex flex-wrap gap-2"
          >
            {[{ value: 'ALL' as const, label: 'Todas' }, ...TOPICS].map((t) => (
              <Button
                key={t.value}
                size="sm"
                variant={topic === t.value ? 'default' : 'outline'}
                aria-pressed={topic === t.value}
                onClick={() => setTopic(t.value)}
              >
                {t.label}
              </Button>
            ))}
          </div>
          <NewsList
            key={`${view}-${topic}`}
            topic={topic === 'ALL' ? undefined : topic}
            mine={mine}
          />
          <p className="text-xs text-muted-foreground">
            Manchetes do InfoMoney e da Agência Brasil. O Nummia não tem vínculo
            com os veículos, e as notícias não são recomendação de investimento.
          </p>
        </>
      )}
    </div>
  )
}
