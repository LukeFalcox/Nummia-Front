/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { SITE_URL, parsePost, renderIndex, renderPost } from './render'
import type { Post } from './render'

/**
 * Gera o blog como HTML estático no build (dist/blog/index.html e
 * dist/blog/<slug>.html) e o sitemap.xml com as páginas do site e os artigos.
 * Para publicar um artigo: criar blog/posts/<slug>.md (veja blog/README.md).
 *
 * No Cloudflare Pages, blog/<slug>.html é servido em /blog/<slug>.
 */

const POSTS_DIR = join(import.meta.dirname, 'posts')

/** Páginas públicas da SPA que entram no sitemap. */
const SITE_PAGES = [
  { path: '/', lastmod: '2026-12-14', changefreq: 'weekly', priority: '1.0' },
  {
    path: '/precos',
    lastmod: '2026-12-11',
    changefreq: 'monthly',
    priority: '0.9',
  },
  {
    path: '/raio-x',
    lastmod: '2026-12-24',
    changefreq: 'monthly',
    priority: '0.9',
  },
  {
    path: '/baixar',
    lastmod: '2026-12-23',
    changefreq: 'monthly',
    priority: '0.8',
  },
  { path: '/blog/', lastmod: '', changefreq: 'weekly', priority: '0.8' },
  {
    path: '/cadastro',
    lastmod: '2026-12-05',
    changefreq: 'yearly',
    priority: '0.6',
  },
  {
    path: '/termos',
    lastmod: '2026-12-01',
    changefreq: 'yearly',
    priority: '0.3',
  },
  {
    path: '/privacidade',
    lastmod: '2026-12-01',
    changefreq: 'yearly',
    priority: '0.3',
  },
]

export function loadPosts(): Post[] {
  return readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) =>
      parsePost(f.slice(0, -3), readFileSync(join(POSTS_DIR, f), 'utf8')),
    )
    .sort(
      (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title),
    )
}

export function renderSitemap(posts: Post[]): string {
  const newest = posts
    .map((p) => p.updated ?? p.date)
    .sort()
    .at(-1)
  const urls = [
    ...SITE_PAGES.map((p) => ({ ...p, lastmod: p.lastmod || newest || '' })),
    ...posts.map((p) => ({
      path: `/blog/${p.slug}`,
      lastmod: p.updated ?? p.date,
      changefreq: 'monthly',
      priority: '0.7',
    })),
  ]
  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${SITE_URL}${u.path}</loc>\n` +
        (u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : '') +
        `    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
}

export function blogPlugin(): Plugin {
  return {
    name: 'nummia-blog',

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0]
        let html: string | undefined
        let type = 'text/html; charset=utf-8'
        try {
          if (path === '/sitemap.xml') {
            html = renderSitemap(loadPosts())
            type = 'application/xml; charset=utf-8'
          } else if (path === '/blog' || path === '/blog/') {
            html = renderIndex(loadPosts())
          } else {
            const slug = /^\/blog\/([a-z0-9-]+?)(?:\.html)?$/.exec(path)?.[1]
            const posts = slug ? loadPosts() : []
            const post = posts.find((p) => p.slug === slug)
            if (post) html = renderPost(post, posts)
          }
        } catch (err) {
          next(err)
          return
        }
        if (html === undefined) {
          next()
          return
        }
        res.setHeader('Content-Type', type)
        res.end(html)
      })
    },

    generateBundle() {
      const posts = loadPosts()
      this.emitFile({
        type: 'asset',
        fileName: 'blog/index.html',
        source: renderIndex(posts),
      })
      for (const post of posts) {
        this.emitFile({
          type: 'asset',
          fileName: `blog/${post.slug}.html`,
          source: renderPost(post, posts),
        })
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: renderSitemap(posts),
      })
    },
  }
}
