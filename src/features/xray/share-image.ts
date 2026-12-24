import { downloadFile } from '#/lib/download'
import type { XrayReport } from './analyze'

const WIDTH = 1080
const HEIGHT = 1350
const MARGIN = 96

const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"

/**
 * Imagem do resultado para redes sociais. Só porcentagens e quantidades: nenhum valor em
 * reais e nenhum nome de loja, pessoa ou banco sai daqui.
 */
export function drawXrayImage(report: XrayReport): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas indisponível')

  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 400,
  ) => {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }
  const bar = (
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    color: string,
  ) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, radius)
    ctx.fill()
  }

  ctx.fillStyle = '#08201f'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  text('Raio-X do meu extrato', MARGIN, 190, 76, '#ffffff', 700)
  text('Para onde foi o meu dinheiro', MARGIN, 250, 36, '#9db3b1')

  const top = report.categories.slice(0, 5)
  const inner = WIDTH - MARGIN * 2
  top.forEach((category, i) => {
    const y = 350 + i * 128
    text(category.name, MARGIN, y, 38, '#ffffff', 600)
    ctx.textAlign = 'right'
    text(
      percentLabel(category.percentage),
      WIDTH - MARGIN,
      y,
      38,
      '#ffffff',
      700,
    )
    ctx.textAlign = 'left'
    bar(MARGIN, y + 22, inner, 24, 12, '#17393a')
    bar(
      MARGIN,
      y + 22,
      Math.max(24, (inner * category.percentage) / 100),
      24,
      12,
      category.color,
    )
  })

  const facts = shareFacts(report)
  facts.forEach((fact, i) =>
    text(fact, MARGIN, 1030 + i * 56, 36, '#d5e3e1', 500),
  )

  ctx.fillStyle = '#17393a'
  ctx.fillRect(MARGIN, 1180, inner, 2)
  text('Faça o seu, grátis e sem cadastro', MARGIN, 1244, 34, '#9db3b1')
  text('nummia.app.br/raio-x', MARGIN, 1294, 40, '#3ecf9a', 700)
  return canvas
}

function percentLabel(value: number): string {
  return value < 1 ? 'menos de 1%' : `${Math.round(value)}%`
}

function shareFacts(report: XrayReport): Array<string> {
  const facts: Array<string> = []
  const recurring = report.recurring.length
  if (recurring > 0)
    facts.push(
      recurring === 1
        ? '1 cobrança que se repete todo mês'
        : `${recurring} cobranças que se repetem todo mês`,
    )
  const small = report.small.reduce((total, s) => total + s.count, 0)
  if (small > 0) facts.push(`${small} pequenos gastos somados`)
  return facts
}

/** Abre o menu de compartilhar do aparelho; onde ele não existe, baixa a imagem. */
export async function shareXray(report: XrayReport): Promise<void> {
  const canvas = drawXrayImage(report)
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!blob) throw new Error('imagem não gerada')
  const file = new File([blob], 'raio-x-do-extrato.png', { type: 'image/png' })
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (
    touch &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      // Fechar o menu sem compartilhar não é erro.
      if (!(err instanceof DOMException && err.name === 'AbortError')) throw err
    }
    return
  }
  downloadFile(file, file.name, file.type)
}
