import { useEffect } from 'react'

export const SITE_URL = 'https://nummia.app.br'

const DEFAULT_TITLE = 'Nummia — controle financeiro para casais e famílias'
const DEFAULT_DESCRIPTION =
  'Organize as contas da casa em um só lugar: cada um lança do seu celular e todo mundo vê o mesmo orçamento. Sem conectar o banco. Comece grátis.'

interface PageMeta {
  /** Título da aba e das prévias em redes sociais. */
  title?: string
  description?: string
  /** Caminho canônico da página, ex.: `/precos`. */
  path?: string
  /** Pede aos buscadores para não indexar a página. */
  noindex?: boolean
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`,
  )
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

/**
 * Atualiza título, descrição, link canônico e tags Open Graph/Twitter da página.
 * Os valores padrão ficam no `index.html`, que é o que as redes sociais leem
 * (elas não executam JavaScript); o Google executa e usa os valores daqui.
 */
export function usePageMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  path,
  noindex = false,
}: PageMeta = {}) {
  useEffect(() => {
    // Valores em reais vêm com espaço não separável; nas prévias fica melhor o comum.
    const desc = description.replace(/\u00a0/g, ' ')
    const fullTitle = title ? `${title} | Nummia` : DEFAULT_TITLE
    document.title = fullTitle
    setMeta('name', 'description', desc)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', desc)
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', desc)
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow')
    if (path !== undefined) {
      const url = `${SITE_URL}${path}`
      setMeta('property', 'og:url', url)
      setCanonical(url)
    }
  }, [title, description, path, noindex])
}
