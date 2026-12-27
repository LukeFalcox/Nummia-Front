import type { LucideIcon } from 'lucide-react'
import { FitValue } from '#/components/money'
import { Card } from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'

export interface Stat {
  label: string
  /** Sem valor, mostra o carregamento. */
  value?: string
  hint?: string
  icon?: LucideIcon
  /** Cor do valor, quando ela quer dizer algo (ex.: text-expense). */
  className?: string
}

const columns: Record<number, string> = {
  1: 'sm:grid-cols-1',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
}

function StatItem({ stat, featured }: { stat: Stat; featured?: boolean }) {
  const { icon: Icon } = stat
  return (
    <div
      data-slot="stat"
      className={cn(
        // No celular, uma linha por número: nome à esquerda, valor à direita.
        'flex min-w-0 px-4 sm:flex-col sm:gap-1 sm:px-6 sm:py-5',
        featured ? 'flex-col gap-1 py-5' : 'items-center gap-3 py-3',
        'sm:items-stretch',
      )}
    >
      <div className={cn('min-w-0', !featured && 'max-sm:flex-1')}>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {Icon && <Icon className="size-4 shrink-0 max-sm:hidden" />}
          {stat.label}
        </p>
        {stat.hint && !featured && (
          <p className="text-xs text-muted-foreground sm:hidden">{stat.hint}</p>
        )}
      </div>
      {stat.value === undefined ? (
        <Skeleton className="h-8 w-28" />
      ) : (
        <FitValue
          size={featured ? 2.25 : 1.5}
          className={cn(!featured && 'max-sm:flex-1 max-sm:text-right')}
          textClassName={cn('tracking-tight', stat.className)}
        >
          {stat.value}
        </FitValue>
      )}
      {stat.hint && (
        <p
          className={cn(
            'text-xs text-muted-foreground',
            !featured && 'max-sm:hidden',
          )}
        >
          {stat.hint}
        </p>
      )}
    </div>
  )
}

/**
 * Os números do topo da tela em um quadro só, separados por linhas. Com `featured`, o
 * primeiro aparece maior: é a resposta que a pessoa veio buscar.
 */
export function StatPanel({
  stats,
  featured,
  note,
}: {
  stats: Array<Stat>
  featured?: Stat
  note?: string
}) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className={cn(featured && 'xl:grid xl:grid-cols-[1fr_2fr]')}>
        {featured && (
          <div className="grid border-b xl:border-r xl:border-b-0">
            <StatItem stat={featured} featured />
          </div>
        )}
        {/* As linhas são o fundo aparecendo no vão de 1 px entre os números. */}
        <div className={cn('grid gap-px bg-border', columns[stats.length])}>
          {stats.map((stat) => (
            <div key={stat.label} className="grid bg-card">
              <StatItem stat={stat} />
            </div>
          ))}
        </div>
      </div>
      {note && (
        <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-6">
          {note}
        </p>
      )}
    </Card>
  )
}
