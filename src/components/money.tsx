import { cn, formatCurrency } from '#/lib/utils'
import type { TransactionType } from '#/api/types'

/** Em listas no celular, valores de 1 milhão em diante usam letra menor. */
export function longAmountClass(value: number) {
  return Math.abs(value) >= 1_000_000 ? 'max-sm:text-xs' : undefined
}

/**
 * Valor em destaque, em uma linha só. A letra diminui o quanto for preciso para o valor
 * caber na caixa, de qualquer largura. Ocupa a largura toda de onde está.
 */
export function FitValue({
  children: text,
  className,
  textClassName,
  size = 1.5,
}: {
  children: string
  /** Classes da caixa (largura, posição). */
  className?: string
  textClassName?: string
  /** Tamanho normal da letra, em rem. */
  size?: number
}) {
  // Um caractere ocupa em média menos de 0,6 da altura da letra.
  const fit = 100 / (Math.max(text.length, 1) * 0.6)
  return (
    <div className={cn('@container min-w-0', className)}>
      <p
        className={cn(
          'leading-snug font-semibold whitespace-nowrap tabular-nums',
          textClassName,
        )}
        style={{ fontSize: `min(${size}rem, ${fit.toFixed(2)}cqw)` }}
      >
        {text}
      </p>
    </div>
  )
}

/** Despesas em vermelho com "−", receitas em verde com "+", dinheiro que só mudou de lugar neutro. */
export function Money({
  value,
  type,
  ownMoney = false,
  className,
}: {
  value: number
  type?: TransactionType
  ownMoney?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'font-medium whitespace-nowrap tabular-nums',
        longAmountClass(value),
        !ownMoney && type === 'INCOME' && 'text-income',
        !ownMoney && type === 'EXPENSE' && 'text-expense',
        (ownMoney || type === 'TRANSFER') && 'text-muted-foreground',
        className,
      )}
    >
      {type === 'INCOME' ? '+ ' : type === 'EXPENSE' ? '− ' : ''}
      {formatCurrency(value)}
    </span>
  )
}
