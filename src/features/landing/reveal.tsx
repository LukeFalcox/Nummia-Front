import type { ReactNode } from 'react'
import * as m from 'motion/react-m'
import { EASE_OUT } from './motion'

/** Faz o conteúdo surgir suavemente quando entra na tela (respeita "reduzir movimento"). */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  /** Atraso em ms, para animar itens em sequência. */
  delay?: number
}) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.7, ease: EASE_OUT, delay: delay / 1000 }}
    >
      {children}
    </m.div>
  )
}
