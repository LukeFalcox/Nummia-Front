import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { FileUp } from 'lucide-react'
import {
  apiErrorMessage,
  apiFieldErrors,
  categoryApi,
  transactionApi,
} from '#/api/api'
import type { Category } from '#/api/types'
import { Field, FormError } from '#/components/form'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { ImportStatementDialog } from '#/features/import/import-statement-dialog'
import {
  DEFAULT_WALLET,
  ensureAccount,
} from '#/features/onboarding/default-account'
import { parseAmount, todayISO } from '#/lib/utils'

/**
 * Primeiro lançamento direto no painel, sem precisar cadastrar uma conta antes.
 * Quem prefere pode começar importando o extrato do banco.
 */
export function FirstExpenseForm({
  onSaved,
}: {
  /** Recebe a frase que confirma o que foi lançado. */
  onSaved: (message: string) => void
}) {
  const [categories, setCategories] = useState<Array<Category>>([])
  const [importOpen, setImportOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let current = true
    categoryApi.list('EXPENSE').then(
      (list) => current && setCategories(list.filter((c) => !c.archived)),
      (e: unknown) => current && setError(apiErrorMessage(e)),
    )
    return () => {
      current = false
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = parseAmount(form.get('amount'))
    const description = String(form.get('description')).trim()
    const invalid: Record<string, string> = {}
    if (!(amount > 0)) invalid.amount = 'Informe um valor maior que zero.'
    if (!description) invalid.description = 'Conte com o que você gastou.'
    setFieldErrors(invalid)
    setError(null)
    if (Object.keys(invalid).length > 0) return
    setSubmitting(true)
    try {
      const account = await ensureAccount(DEFAULT_WALLET)
      await transactionApi.create({
        type: 'EXPENSE',
        amount,
        description,
        date: String(form.get('date')),
        accountId: account.id,
        categoryId: String(form.get('categoryId')),
        recurring: false,
      })
      onSaved(
        `Pronto, gasto lançado na conta “${account.name}”. Você pode mudar o nome dela em Contas e cartões.`,
      )
    } catch (err) {
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Quanto foi? (R$)"
            htmlFor="first-amount"
            error={fieldErrors.amount}
          >
            <Input
              id="first-amount"
              name="amount"
              inputMode="decimal"
              required
              placeholder="0,00"
            />
          </Field>
          <Field
            label="Com o quê?"
            htmlFor="first-description"
            error={fieldErrors.description}
          >
            <Input
              id="first-description"
              name="description"
              required
              maxLength={120}
              placeholder="Ex.: Supermercado"
            />
          </Field>
          <Field
            label="Categoria"
            htmlFor="first-category"
            error={fieldErrors.categoryId}
          >
            <NativeSelect id="first-category" name="categoryId" required>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Quando?" htmlFor="first-date" error={fieldErrors.date}>
            <Input
              id="first-date"
              name="date"
              type="date"
              required
              defaultValue={todayISO()}
            />
          </Field>
        </div>
        <FormError message={error} />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            disabled={submitting || categories.length === 0}
          >
            {submitting ? 'Lançando…' : 'Lançar gasto'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setImportOpen(true)}
          >
            <FileUp /> Prefiro importar o extrato do banco
          </Button>
        </div>
      </form>
      <ImportStatementDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(count) =>
          onSaved(
            count === 1
              ? 'Pronto, 1 lançamento importado.'
              : `Pronto, ${count} lançamentos importados.`,
          )
        }
      />
    </>
  )
}
