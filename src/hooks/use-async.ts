import { useCallback, useEffect, useRef, useState } from 'react'

interface AsyncState<T> {
  data: T | undefined
  error: unknown
  isLoading: boolean
}

/**
 * Hook simples para carregar dados de um serviço.
 * Pode ser substituído por TanStack Query quando o volume de dados crescer.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: ReadonlyArray<unknown> = [],
) {
  const [state, setState] = useState<AsyncState<T>>({
    data: undefined,
    error: undefined,
    isLoading: true,
  })
  const fnRef = useRef(fn)
  fnRef.current = fn
  // Identifica a chamada mais recente: respostas de chamadas anteriores que
  // cheguem depois (ex.: trocar de mês rapidamente) são descartadas.
  const latestCall = useRef(0)

  const run = useCallback(async () => {
    const call = ++latestCall.current
    setState((s) => ({ ...s, isLoading: true, error: undefined }))
    try {
      const data = await fnRef.current()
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
