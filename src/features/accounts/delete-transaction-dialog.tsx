import { useState } from 'react'
import { apiErrorMessage, transactionApi } from '#/api/api'
import type { DeleteScope, Transaction } from '#/api/types'
import { FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'

/** Exclusão de uma parcela: só ela, ela e as próximas, ou a compra inteira. */
export function DeleteInstallmentDialog({
  transaction,
  onOpenChange,
  onDeleted,
}: {
  transaction: Transaction | null
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove(scope: DeleteScope) {
    if (!transaction) return
    setBusy(true)
    setError(null)
    try {
      await transactionApi.remove(transaction.id, scope)
      onOpenChange(false)
      onDeleted()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const n = transaction?.installmentNumber ?? 1
  const total = transaction?.installmentTotal ?? 1
  return (
    <Dialog
      open={!!transaction}
      onOpenChange={(open) => {
        if (!open) setError(null)
        onOpenChange(open)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Excluir parcela {n} de {total}
          </DialogTitle>
          <DialogDescription>
            “{transaction?.description}” faz parte de uma compra parcelada. O
            que você quer excluir?
          </DialogDescription>
        </DialogHeader>
        <FormError message={error} />
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void remove('THIS')}
          >
            Só esta parcela
          </Button>
          {n < total && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void remove('FUTURE')}
            >
              Esta e as próximas ({total - n + 1} parcelas)
            </Button>
          )}
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void remove('ALL')}
          >
            A compra inteira ({total} parcelas)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
