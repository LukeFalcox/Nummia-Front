import type { UUID } from '#/api/types'
import { Field } from '#/components/form'
import { NativeSelect } from '#/components/ui/native-select'
import { SHARED, SHARED_LABEL, usePeople } from './people'

/**
 * "De quem é" nos formulários (campo `person`). Começa com quem está lançando ou, ao editar,
 * com a pessoa do item. Não aparece para quem usa sozinho.
 */
export function PersonField({
  id,
  item,
  value,
  onChange,
  hint,
}: {
  id: string
  /** Item em edição; sem `personId`, ele é da casa. */
  item?: { personId?: UUID }
  /** Com `value` e `onChange`, quem usa o campo controla a escolha. */
  value?: string
  onChange?: (person: string) => void
  hint?: string
}) {
  const people = usePeople()
  if (people.length === 0) return null
  const current = item ? (item.personId ?? SHARED) : people[0].id
  const left = current !== SHARED && !people.some((p) => p.id === current)
  return (
    <Field label="De quem é" htmlFor={id} hint={hint}>
      <NativeSelect
        id={id}
        name="person"
        {...(onChange
          ? { value, onChange: (e) => onChange(e.target.value) }
          : { defaultValue: current })}
      >
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.isMe ? `${p.name} (eu)` : p.name}
          </option>
        ))}
        <option value={SHARED}>{SHARED_LABEL} (de todos)</option>
        {left && <option value={current}>Quem já saiu da família</option>}
      </NativeSelect>
    </Field>
  )
}

/** Valor do campo no envio; `undefined` (campo ausente) deixa a API decidir. */
export function personFrom(form: FormData): string | undefined {
  const value = form.get('person')
  return typeof value === 'string' && value ? value : undefined
}
