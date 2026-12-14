import { escapeHtml, markdownToHtml } from './markdown'

/**
 * Páginas do blog em HTML estático (sem JavaScript), para o Google ler o texto
 * direto na primeira resposta. O app em si continua sendo a SPA.
 */

export const SITE_URL = 'https://nummia.app.br'

export interface Post {
  slug: string
  title: string
  /** Título da aba e do resultado do Google, se diferente do título do artigo. */
  seoTitle?: string
  description: string
  /** yyyy-MM-dd */
  date: string
  updated?: string
  body: string
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTHS[m - 1]} de ${y}`
}

function readingMinutes(md: string): number {
  return Math.max(1, Math.round(md.split(/\s+/).length / 200))
}

function signupUrl(campaign: string): string {
  return `/cadastro?utm_source=blog&utm_medium=organico&utm_campaign=${campaign}`
}

export function parsePost(slug: string, source: string): Post {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(
    source.replace(/\r\n/g, '\n'),
  )
  if (!match) throw new Error(`blog/posts/${slug}.md: falta o cabeçalho ---`)
  const meta: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const kv = /^(\w+):\s*(.*)$/.exec(line)
    if (kv) meta[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  for (const key of ['title', 'description', 'date']) {
    if (!meta[key]) throw new Error(`blog/posts/${slug}.md: falta "${key}"`)
  }
  return {
    slug,
    title: meta.title,
    seoTitle: meta.seoTitle,
    description: meta.description,
    date: meta.date,
    updated: meta.updated,
    body: match[2],
  }
}

const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true" width="28" height="28"><rect width="32" height="32" rx="8" fill="#0f9f74"/><path d="M9 23V9l14 14V9" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

const CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2b2f;background:#f8faf9;line-height:1.7;font-size:17px}
a{color:#0b8a64}
a:hover{color:#06654a}
.wrap{max-width:760px;margin:0 auto;padding:0 20px}
header.site{background:#fff;border-bottom:1px solid #e3e9e8}
header.site .wrap{max-width:1080px;display:flex;align-items:center;justify-content:space-between;height:64px}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:600;font-size:18px;color:#1d2b2f;text-decoration:none}
nav.top{display:flex;align-items:center;gap:20px;font-size:15px}
nav.top a{color:#53656a;text-decoration:none}
nav.top a:hover{color:#1d2b2f}
.btn{display:inline-block;background:#0f9f74;color:#fff!important;text-decoration:none;font-weight:600;border-radius:10px;padding:10px 18px;font-size:15px;line-height:1.3}
.btn:hover{background:#0b8a64}
.crumbs{font-size:14px;color:#6b7c80;margin:32px 0 8px}
.crumbs a{color:#6b7c80}
h1{font-size:clamp(30px,5vw,42px);line-height:1.2;letter-spacing:-.02em;margin:8px 0 16px}
.lead{font-size:19px;color:#4b5d62;margin:0 0 12px}
.meta{font-size:14px;color:#6b7c80;margin-bottom:28px}
article h2{font-size:26px;line-height:1.3;letter-spacing:-.01em;margin:44px 0 12px}
article h3{font-size:20px;margin:32px 0 8px}
article p,article li{color:#2b3b40}
article ul,article ol{padding-left:24px}
article li{margin:6px 0}
blockquote{margin:24px 0;padding:14px 20px;border-left:4px solid #0f9f74;background:#eef7f3;border-radius:0 10px 10px 0}
blockquote p{margin:0}
.table{overflow-x:auto;margin:20px 0}
table{border-collapse:collapse;width:100%;font-size:15px;background:#fff}
th,td{border:1px solid #e3e9e8;padding:10px 12px;text-align:left;vertical-align:top}
th{background:#f1f5f4}
.toc{background:#fff;border:1px solid #e3e9e8;border-radius:14px;padding:16px 22px;margin:0 0 28px;font-size:15px}
.toc p{margin:0 0 6px;font-weight:600}
.toc ol{margin:0;padding-left:20px}
.cta{margin:48px 0;padding:28px;border-radius:18px;background:#0f2a2b;color:#e8f1ef}
.cta h2{margin:0 0 8px;font-size:24px;color:#fff}
.cta p{margin:0 0 18px;color:#c4d6d2}
.cards{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin:20px 0 48px}
.card{display:block;background:#fff;border:1px solid #e3e9e8;border-radius:14px;padding:20px;text-decoration:none;color:#1d2b2f;transition:border-color .15s}
.card:hover{border-color:#0f9f74;color:#1d2b2f}
.card h3{margin:0 0 8px;font-size:18px;line-height:1.35}
.card p{margin:0;font-size:15px;color:#53656a;line-height:1.55}
.card span{display:block;margin-top:12px;font-size:13px;color:#6b7c80}
footer.site{border-top:1px solid #e3e9e8;background:#fff;margin-top:40px;font-size:14px;color:#6b7c80}
footer.site .wrap{max-width:1080px;padding:28px 20px;display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between}
footer.site nav{display:flex;flex-wrap:wrap;gap:8px 18px}
footer.site a{color:#6b7c80;text-decoration:none}
footer.site a:hover{color:#1d2b2f}
@media (max-width:600px){nav.top .hide-sm{display:none}body{font-size:16px}}
`

interface Shell {
  title: string
  description: string
  path: string
  type: 'article' | 'website'
  jsonLd: object
  main: string
}

function page({ title, description, path, type, jsonLd, main }: Shell): string {
  const url = `${SITE_URL}${path}`
  const t = escapeHtml(title)
  const d = escapeHtml(description)
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${t}</title>
<meta name="description" content="${d}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0f2a2b">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Nummia">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:image" content="${SITE_URL}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${SITE_URL}/og-image.png">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS.trim()}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header class="site"><div class="wrap">
<a class="brand" href="/">${LOGO}Nummia</a>
<nav class="top"><a class="hide-sm" href="/blog/">Blog</a><a class="hide-sm" href="/precos">Preços</a><a href="/login">Entrar</a><a class="btn" href="${signupUrl('topo')}">Criar conta grátis</a></nav>
</div></header>
<main class="wrap">
${main}
</main>
<footer class="site"><div class="wrap">
<span>© ${new Date().getFullYear()} Nummia · Controle financeiro pessoal</span>
<nav><a href="/">Início</a><a href="/blog/">Blog</a><a href="/precos">Preços</a><a href="/termos">Termos de Uso</a><a href="/privacidade">Privacidade</a><a href="mailto:contato@nummia.app.br">Contato</a></nav>
</div></footer>
</body>
</html>
`
}

const PUBLISHER = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'Nummia',
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/icon-512.png`,
}

function card(post: Post): string {
  return `<a class="card" href="/blog/${post.slug}"><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.description)}</p><span>${formatDate(post.date)} · ${readingMinutes(post.body)} min de leitura</span></a>`
}

export function renderPost(post: Post, all: Post[]): string {
  const { html, headings } = markdownToHtml(post.body)
  const path = `/blog/${post.slug}`
  const related = all.filter((p) => p.slug !== post.slug).slice(0, 3)
  const toc =
    headings.length >= 3
      ? `<nav class="toc" aria-label="Neste artigo"><p>Neste artigo</p><ol>${headings
          .map((h) => `<li><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
          .join('')}</ol></nav>`
      : ''

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': `${SITE_URL}${path}#article`,
        headline: post.title,
        description: post.description,
        datePublished: post.date,
        dateModified: post.updated ?? post.date,
        inLanguage: 'pt-BR',
        mainEntityOfPage: `${SITE_URL}${path}`,
        image: `${SITE_URL}/og-image.png`,
        author: { '@id': `${SITE_URL}/#organization` },
        publisher: PUBLISHER,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Início',
            item: `${SITE_URL}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Blog',
            item: `${SITE_URL}/blog/`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: post.title,
            item: `${SITE_URL}${path}`,
          },
        ],
      },
    ],
  }

  const updated =
    post.updated && post.updated !== post.date
      ? ` · atualizado em ${formatDate(post.updated)}`
      : ''

  const main = `<p class="crumbs"><a href="/">Início</a> › <a href="/blog/">Blog</a></p>
<article>
<h1>${escapeHtml(post.title)}</h1>
<p class="lead">${escapeHtml(post.description)}</p>
<p class="meta">Equipe Nummia · ${formatDate(post.date)}${updated} · ${readingMinutes(post.body)} min de leitura</p>
${toc}
${html}
</article>
<section class="cta">
<h2>Coloque isso em prática no Nummia</h2>
<p>Contas, cartões, gastos, limites por categoria e metas num só lugar, sem dar a senha do banco. O plano Grátis não pede cartão.</p>
<a class="btn" href="${signupUrl(post.slug)}">Criar conta grátis</a>
</section>
<h2 style="font-size:22px;margin:0">Leia também</h2>
<div class="cards">${related.map(card).join('')}</div>`

  return page({
    title: `${post.seoTitle ?? post.title} | Nummia`,
    description: post.description,
    path,
    type: 'article',
    jsonLd,
    main,
  })
}

export function renderIndex(posts: Post[]): string {
  const description =
    'Guias práticos de finanças pessoais: como organizar o dinheiro, montar um orçamento, controlar o cartão de crédito e acompanhar os gastos do mês.'
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${SITE_URL}/blog/#blog`,
    name: 'Blog do Nummia',
    description,
    url: `${SITE_URL}/blog/`,
    inLanguage: 'pt-BR',
    publisher: PUBLISHER,
    blogPost: posts.map((p) => ({
      '@type': 'BlogPosting',
      headline: p.title,
      url: `${SITE_URL}/blog/${p.slug}`,
      datePublished: p.date,
    })),
  }
  const main = `<p class="crumbs"><a href="/">Início</a> › Blog</p>
<h1>Blog do Nummia</h1>
<p class="lead">${escapeHtml(description)}</p>
<div class="cards">${posts.map(card).join('')}</div>`

  return page({
    title: 'Blog do Nummia: guias de finanças pessoais',
    description,
    path: '/blog/',
    type: 'website',
    jsonLd,
    main,
  })
}
