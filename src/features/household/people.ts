import { useSyncExternalStore } from 'react'
import { householdApi } from '#/api/api'
import type { PersonParam, UUID } from '#/api/types'
import { authStore, useAuth } from '#/features/auth/auth-store'
import { useAsync } from '#/hooks/use-async'
import { clearCache } from '#/lib/query-cache'

export interface Person {
  id: UUID
  /** Primeiro nome; o nome completo se duas pessoas têm o mesmo primeiro nome. */
  name: string
  isMe: boolean
}

export const SHARED = 'SHARED'
export const SHARED_LABEL = 'Da casa'

// ---------- Quem participa ----------

/** Várias partes da mesma tela pedem a lista: uma chamada serve a todas por alguns segundos. */
const TTL = 30_000
let cache:
  { userId: UUID; at: number; people: Promise<Array<Person>> } | undefined

async function fetchPeople(userId: UUID): Promise<Array<Person>> {
  const { people } = await householdApi.overview()
  if (people.length < 2) return []
  const first = (name: string) => name.trim().split(/\s+/)[0]
  const names = people.map((p) => first(p.name).toLowerCase())
  return people
    .map((p, i) => ({
      id: p.id,
      name:
        names.indexOf(names[i]) === names.lastIndexOf(names[i])
          ? first(p.name)
          : p.name,
      isMe: p.id === userId,
    }))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe))
}

function loadPeople(userId: UUID): Promise<Array<Person>> {
  if (cache?.userId === userId && Date.now() - cache.at < TTL)
    return cache.people
  // Sem a lista, as telas funcionam como as de quem usa sozinho.
  const people = fetchPeople(userId).catch(() => {
    cache = undefined
    return []
  })
  cache = { userId, at: Date.now(), people }
  return people
}

/** Chamar quando alguém entra ou sai da conta família. */
export function forgetPeople() {
  cache = undefined
  // Os dados mostrados passam a ser os de outra casa.
  clearCache()
}

/** Quem participa da conta família, eu primeiro. Vazio para quem usa sozinho. */
export function usePeople(): Array<Person> {
  const { user } = useAuth()
  const { data } = useAsync(
    () => (user ? loadPeople(user.id) : Promise.resolve([])),
    [user?.id],
  )
  return data ?? []
}

/** De quem é um item, para mostrar na lista. `undefined` para quem usa sozinho. */
export function personLabel(people: Array<Person>, personId?: UUID) {
  if (people.length === 0) return undefined
  if (!personId) return SHARED_LABEL
  return (
    people.find((p) => p.id === personId)?.name ?? 'Quem já saiu da família'
  )
}

// ---------- Filtro ----------

/**
 * A escolha vale para todas as telas e continua ao recarregar a página, até fechar a aba.
 * Guardada com o usuário: quem entra depois na mesma aba começa vendo tudo.
 */
const KEY = 'nummia.personFilter'
const listeners = new Set<() => void>()

function readFilter() {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

let stored = readFilter()

function setFilter(value: PersonParam | undefined) {
  const userId = authStore.getUser()?.id
  stored = value && userId ? `${userId}|${value}` : null
  try {
    if (stored) sessionStorage.setItem(KEY, stored)
    else sessionStorage.removeItem(KEY)
  } catch {
    /* armazenamento indisponível: vale até recarregar */
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** O filtro guardado, antes de saber se a pessoa ainda participa da família. */
export function savedPerson(userId?: UUID): PersonParam | undefined {
  const [owner, value] = stored?.split('|') ?? []
  return userId && owner === userId ? value : undefined
}

/** `person` é o parâmetro para a API: `undefined` = todos. */
export function usePersonFilter() {
  const { user } = useAuth()
  const people = usePeople()
  const saved = useSyncExternalStore(subscribe, () => savedPerson(user?.id))
  // A pessoa escolhida saiu da família: volta para todos.
  const gone =
    people.length > 0 && saved !== SHARED && !people.some((p) => p.id === saved)
  const person: PersonParam | undefined = gone ? undefined : saved
  return { people, person, setPerson: setFilter }
}
