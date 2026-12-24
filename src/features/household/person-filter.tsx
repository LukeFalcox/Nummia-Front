import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { SHARED, SHARED_LABEL, usePersonFilter } from './people'

const ALL = 'ALL'

/** Todos, cada pessoa ou o que é da casa. Não aparece para quem usa sozinho. */
export function PersonFilter() {
  const { people, person, setPerson } = usePersonFilter()
  if (people.length === 0) return null
  return (
    <Tabs
      value={person ?? ALL}
      onValueChange={(v) => setPerson(v === ALL ? undefined : v)}
      className="max-w-full overflow-x-auto"
    >
      <TabsList aria-label="De quem">
        <TabsTrigger value={ALL}>Todos</TabsTrigger>
        {people.map((p) => (
          <TabsTrigger key={p.id} value={p.id}>
            {p.isMe ? 'Só eu' : p.name}
          </TabsTrigger>
        ))}
        <TabsTrigger value={SHARED}>{SHARED_LABEL}</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
