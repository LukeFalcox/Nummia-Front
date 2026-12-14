/**
 * Conversor de Markdown bem pequeno, só com o que os artigos do blog usam:
 * títulos (## e ###), parágrafos, listas (- e 1.), tabelas simples, citações (>),
 * **negrito**, *itálico* e [links](url). Escapa o HTML do texto.
 */

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => {
      const external =
        /^https?:\/\//.test(href) && !href.includes('nummia.app.br')
      const rel = external ? ' rel="noopener" target="_blank"' : ''
      return `<a href="${href}"${rel}>${label}</a>`
    })
}

export interface Heading {
  id: string
  text: string
}

export function markdownToHtml(md: string): {
  html: string
  headings: Heading[]
} {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  const headings: Heading[] = []
  let i = 0

  const isBlockStart = (line: string) =>
    /^(#{2,3} |- |\d+\. |> |\|)/.test(line) || line.trim() === ''

  while (i < lines.length) {
    const line = lines[i]

    if (line.trim() === '') {
      i++
      continue
    }

    const heading = /^(#{2,3}) (.+)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      const text = heading[2].trim()
      const id = slugify(text)
      if (level === 2) headings.push({ id, text })
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`)
      i++
      continue
    }

    if (/^- /.test(line) || /^\d+\. /.test(line)) {
      const ordered = /^\d+\. /.test(line)
      const pattern = ordered ? /^\d+\. / : /^- /
      const items: string[] = []
      while (i < lines.length && pattern.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(pattern, ''))}</li>`)
        i++
      }
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}>${items.join('')}</${tag}>`)
      continue
    }

    if (/^> /.test(line)) {
      const parts: string[] = []
      while (i < lines.length && /^> /.test(lines[i])) {
        parts.push(lines[i].slice(2))
        i++
      }
      out.push(`<blockquote><p>${inline(parts.join(' '))}</p></blockquote>`)
      continue
    }

    if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i]
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim())
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells)
        i++
      }
      const [head, ...body] = rows
      out.push(
        '<div class="table"><table><thead><tr>' +
          head.map((c) => `<th>${inline(c)}</th>`).join('') +
          '</tr></thead><tbody>' +
          body
            .map(
              (r) =>
                `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`,
            )
            .join('') +
          '</tbody></table></div>',
      )
      continue
    }

    const para: string[] = []
    while (i < lines.length && (para.length === 0 || !isBlockStart(lines[i]))) {
      para.push(lines[i])
      i++
    }
    out.push(`<p>${inline(para.join(' '))}</p>`)
  }

  return { html: out.join('\n'), headings }
}
