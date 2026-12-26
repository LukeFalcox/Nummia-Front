/**
 * Última resposta de cada tela, só em memória: voltar a uma tela mostra na hora o
 * que ela tinha enquanto os dados novos chegam. Nada vai para o armazenamento do
 * aparelho, e tudo é esquecido ao sair da conta ou fechar o app.
 */
const MAX_AGE_MS = 30 * 60_000
/** Uma carga antecipada só serve à tela que abre logo em seguida. */
const PREFETCH_MS = 10_000

const saved = new Map<string, { at: number; data: unknown }>()
const early = new Map<string, { at: number; data: Promise<unknown> }>()
/** Muda ao limpar: respostas pedidas antes não entram na memória da conta seguinte. */
let generation = 0

export function readCache<T>(key: string | undefined): T | undefined {
  const entry = key === undefined ? undefined : saved.get(key)
  return entry && Date.now() - entry.at < MAX_AGE_MS
    ? (entry.data as T)
    : undefined
}

/** Busca os dados (aproveitando a carga antecipada, se houver) e guarda o resultado. */
export async function loadCached<T>(
  key: string | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  if (key === undefined) return fn()
  const started = generation
  const ahead = early.get(key)
  early.delete(key)
  const data =
    ahead && Date.now() - ahead.at < PREFETCH_MS
      ? ((await ahead.data) as T)
      : await fn()
  if (started === generation) saved.set(key, { at: Date.now(), data })
  return data
}

/** Começa a buscar antes de a tela existir (ex.: enquanto o código dela baixa). */
export function prefetch(key: string, fn: () => Promise<unknown>) {
  const ahead = early.get(key)
  if (ahead && Date.now() - ahead.at < PREFETCH_MS) return
  const data = fn()
  // Se falhar e ninguém usar, não é erro; quem usar recebe a falha.
  data.catch(() => undefined)
  early.set(key, { at: Date.now(), data })
}

/** Algo foi gravado: o que foi buscado antes disso não serve mais como resposta nova. */
export function dropPrefetched() {
  early.clear()
}

/** Chamar ao trocar de conta e ao entrar ou sair da conta família. */
export function clearCache() {
  generation++
  saved.clear()
  early.clear()
}
