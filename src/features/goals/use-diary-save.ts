import { useCallback, useEffect, useRef, useState } from 'react'
import { apiErrorMessage, contributionPlanApi } from '#/api/api'
import { readDraft } from '#/features/goals/diary'
import type { Draft } from '#/features/goals/diary'

const WAIT_MS = 800

/** Gravações em ordem, uma por vez. Fica fora da tela: continua se a pessoa sair dela. */
let queue: Promise<unknown> = Promise.resolve()

/** Lê o diário depois do que ainda está sendo gravado, para não trazer o plano antigo. */
export const loadDiary = () => queue.then(contributionPlanApi.list)

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'error'

/** Grava sozinho o mês editado, pouco depois da última mudança ou ao sair da tela. */
export function useDiarySave() {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string>()
  const waiting = useRef(new Map<string, Draft>())
  const running = useRef(0)
  const timer = useRef<number>(undefined)

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    let invalid = false
    for (const [month, draft] of [...waiting.current]) {
      const body = readDraft(draft)
      if (!body) {
        // Continua esperando: grava quando o campo for corrigido.
        invalid = true
        continue
      }
      waiting.current.delete(month)
      running.current++
      queue = queue.then(async () => {
        let failure: unknown
        try {
          await contributionPlanApi.save(month, body)
        } catch (err) {
          failure = err
          // Uma mudança mais nova do mesmo mês já leva esta junto.
          if (!waiting.current.has(month)) waiting.current.set(month, draft)
        }
        running.current--
        if (failure) {
          setError(apiErrorMessage(failure))
          setStatus('error')
        } else if (running.current === 0 && waiting.current.size === 0)
          setStatus('saved')
      })
    }
    if (invalid) setStatus('invalid')
  }, [])

  const save = useCallback(
    (month: string, draft: Draft) => {
      waiting.current.set(month, draft)
      setStatus(readDraft(draft) ? 'saving' : 'invalid')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(flush, WAIT_MS)
    },
    [flush],
  )

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    const onLeave = (event: BeforeUnloadEvent) => {
      if (waiting.current.size === 0 && running.current === 0) return
      flush()
      event.preventDefault()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('beforeunload', onLeave)
      flush()
    }
  }, [flush])

  return { status, error, save, flush }
}
