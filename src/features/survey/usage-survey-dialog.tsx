import { useEffect, useState } from 'react'
import { Heart, MessageCircleQuestion } from 'lucide-react'
import { surveyApi } from '#/api/api'
import type { UsageReason } from '#/api/api'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { Textarea } from '#/components/ui/textarea'
import { cn } from '#/lib/utils'

export const USAGE_REASONS: Array<{ value: UsageReason; label: string }> = [
  { value: 'ORGANIZAR', label: 'Organizar os gastos do dia a dia' },
  { value: 'DIVIDAS', label: 'Sair das dívidas' },
  { value: 'ECONOMIZAR', label: 'Guardar dinheiro ou juntar para uma meta' },
  { value: 'CARTAO', label: 'Controlar o cartão de crédito' },
  { value: 'FAMILIA', label: 'Dividir as contas com a família ou o casal' },
  { value: 'PLANILHA', label: 'Largar a planilha ou o caderno' },
  { value: 'OUTRO_APP', label: 'Vim de outro aplicativo' },
  { value: 'OUTRO', label: 'Outro motivo' },
]

const MAX_REASONS = 3

/** Guarda por usuário que a pesquisa já foi respondida ou dispensada, para não consultar a API à toa. */
const storageKey = (userId: string) => `nummia.survey.${userId}`

function alreadyDone(userId: string) {
  try {
    return localStorage.getItem(storageKey(userId)) !== null
  } catch {
    return false
  }
}

function markDone(userId: string) {
  try {
    localStorage.setItem(storageKey(userId), 'done')
  } catch {
    // armazenamento indisponível: a API responde que não há pesquisa pendente
  }
}

/**
 * Pergunta curta e opcional "por que você usa o Nummia?". O back decide quando mostrar
 * (uma vez, a partir de um dia de conta); fechar a janela conta como "prefiro não responder".
 */
export function UsageSurveyDialog({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [reasons, setReasons] = useState<Array<UsageReason>>([])
  const [otherReason, setOtherReason] = useState('')
  const [missing, setMissing] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (alreadyDone(userId)) return
    let active = true
    // espera o painel carregar antes de abrir a pergunta
    const timer = setTimeout(() => {
      surveyApi
        .status()
        .then(({ pending }) => {
          if (!active) return
          if (pending) setOpen(true)
          else markDone(userId)
        })
        .catch(() => {
          // sem pesquisa desta vez; tenta na próxima visita
        })
    }, 1500)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [userId])

  function toggle(value: UsageReason) {
    setError(null)
    setReasons((current) =>
      current.includes(value)
        ? current.filter((r) => r !== value)
        : current.length < MAX_REASONS
          ? [...current, value]
          : current,
    )
  }

  function close() {
    setOpen(false)
    markDone(userId)
    if (!sent) surveyApi.dismiss().catch(() => {})
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (reasons.length === 0) {
      setError('Escolha pelo menos um motivo.')
      return
    }
    setSending(true)
    try {
      await surveyApi.answer({
        reasons,
        otherReason: reasons.includes('OUTRO')
          ? otherReason.trim() || undefined
          : undefined,
        missing: missing.trim() || undefined,
      })
      setSent(true)
      markDone(userId)
    } catch {
      setError('Não deu para enviar agora. Tente de novo em instantes.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !value && close()}>
      <DialogContent className="sm:max-w-lg">
        {sent ? (
          <>
            <DialogHeader>
              <div className="mx-auto mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary sm:mx-0">
                <Heart className="size-5" />
              </div>
              <DialogTitle>Obrigado por responder!</DialogTitle>
              <DialogDescription>
                Sua resposta ajuda a decidir o que melhorar primeiro no Nummia.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={close}>Fechar</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
              <div className="mx-auto mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary sm:mx-0">
                <MessageCircleQuestion className="size-5" />
              </div>
              <DialogTitle>O que fez você começar a usar o Nummia?</DialogTitle>
              <DialogDescription>
                Leva 10 segundos. Marque até {MAX_REASONS} opções.
              </DialogDescription>
            </DialogHeader>

            <div
              role="group"
              aria-label="Motivos"
              className="grid gap-2 sm:grid-cols-2"
            >
              {USAGE_REASONS.map(({ value, label }) => {
                const selected = reasons.includes(value)
                const blocked = !selected && reasons.length >= MAX_REASONS
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    disabled={blocked}
                    onClick={() => toggle(value)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                      selected
                        ? 'border-primary bg-primary/10 font-medium text-primary'
                        : 'hover:bg-muted/60',
                      blocked && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            {reasons.includes('OUTRO') && (
              <div className="grid gap-1.5">
                <Label htmlFor="survey-other">Qual?</Label>
                <Input
                  id="survey-other"
                  maxLength={200}
                  value={otherReason}
                  onChange={(e) => setOtherReason(e.target.value)}
                />
              </div>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="survey-missing">
                O que falta no Nummia para você? (opcional)
              </Label>
              <Textarea
                id="survey-missing"
                maxLength={500}
                rows={2}
                value={missing}
                onChange={(e) => setMissing(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close}>
                Prefiro não responder
              </Button>
              <Button type="submit" disabled={sending}>
                {sending ? 'Enviando...' : 'Enviar'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
