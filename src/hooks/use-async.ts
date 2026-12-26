import { useCallback, useEffect, useRef, useState } from 'react'
import { loadCached, readCache } from '#/lib/query-cache'

interface AsyncState<T> {
  data: T | undefined
  error: unknown
  isLoading: boolean
}

/**
 * Hook simples para carregar dados de um serviço.
 * Com `cacheKey`, a última resposta fica em memória: a tela abre com ela e troca
 * pelos dados novos quando chegam. A chave precisa conter tudo que muda a resposta.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: ReadonlyArray<unknown> = [],
  cacheKey?: string,
) {
  const [state, setState] = useState<AsyncState<T>>(() => ({
    data: readCache<T>(cacheKey),
    error: undefined,
    isLoading: true,
  }))
  const keyRef = useRef(cacheKey)
  keyRef.current = cacheKey
  const fnRef = useRef(fn)
  fnRef.current = fn
  // Identifica a chamada mais recente: respostas de chamadas anteriores que
  // cheguem depois (ex.: trocar de mês rapidamente) são descartadas.
  const latestCall = useRef(0)

  const run = useCallback(async () => {
    const call = ++latestCall.current
    const key = keyRef.current
    setState((s) => ({
      data: readCache<T>(key) ?? s.data,
      isLoading: true,
      error: undefined,
    }))
    try {
      const data = await loadCached(key, fnRef.current)
      if (call !== latestCall.current) return
      setState({ data, error: undefined, isLoading: false })
    } catch (error) {
      if (call !== latestCall.current) return
      setState((s) => ({ ...s, error, isLoading: false }))
    }
  }, [])

  useEffect(() => {
    void run()
    // Ao desmontar, invalida a chamada em andamento.
    return () => {
      latestCall.current++
    }
  }, deps)

  return { ...state, reload: run }
}
