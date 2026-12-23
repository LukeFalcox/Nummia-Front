import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import {
  LazyMotion,
  MotionConfig,
  animate,
  domAnimation,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react'
import * as m from 'motion/react-m'

/** Desaceleração usada em todas as entradas da página. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

/**
 * Liga o Motion nas páginas públicas. Só o pacote `domAnimation` é carregado, por
 * isso use `m.div` (de `motion/react-m`) em vez de `motion.div`: com `strict`, o
 * segundo dá erro. `reducedMotion="user"` corta os deslocamentos para quem pediu
 * menos movimento no sistema.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}

/** Barra fina no topo que acompanha a leitura da página. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    restDelta: 0.001,
  })
  return (
    <m.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-linear-to-r from-sidebar-primary to-chart-2"
    />
  )
}

/** Título que sobe palavra por palavra, cada uma saindo de trás de uma máscara. */
export function WordReveal({
  words,
  delay = 0,
}: {
  words: Array<{ text: string; className?: string }>
  /** Atraso em segundos. */
  delay?: number
}) {
  return words.map(({ text, className }, i) => (
    <span key={text}>
      {/* a folga (pb/-mb) evita cortar as pernas de letras como "j" e "ç" */}
      <span className="-mb-[0.2em] inline-block overflow-hidden pb-[0.2em] align-bottom">
        <m.span
          className="inline-block"
          initial={{ y: '115%' }}
          animate={{ y: 0 }}
          transition={{
            duration: 0.9,
            ease: EASE_OUT,
            delay: delay + i * 0.09,
          }}
        >
          <span className={className}>{text}</span>
        </m.span>
      </span>
      {i < words.length - 1 && ' '}
    </span>
  ))
}

/** Número que conta de `from` até `value` ao aparecer e desliza quando `value` muda. */
export function AnimatedNumber({
  value,
  from = 0,
  format,
  delay = 0,
  duration = 1.4,
}: {
  value: number
  /** De onde a primeira contagem parte. */
  from?: number
  format: (value: number) => string
  /** Atraso em segundos, só na primeira contagem. */
  delay?: number
  duration?: number
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const reduceMotion = useReducedMotion()
  const counted = useRef(false)
  const current = useMotionValue(from)
  const text = useTransform(current, format)

  useEffect(() => {
    if (!inView) return
    if (reduceMotion) {
      current.set(value)
      return
    }
    const controls = animate(current, value, {
      duration: counted.current ? 0.5 : duration,
      delay: counted.current ? 0 : delay,
      ease: EASE_OUT,
      onComplete: () => {
        counted.current = true
      },
    })
    return () => controls.stop()
  }, [current, delay, duration, inView, reduceMotion, value])

  return (
    <span ref={ref} className="tabular-nums">
      {/* leitores de tela recebem o valor final, não a contagem */}
      <span className="sr-only">{format(value)}</span>
      <m.span aria-hidden="true">{text}</m.span>
    </span>
  )
}
