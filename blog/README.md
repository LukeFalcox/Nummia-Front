# Blog

Artigos em `blog/posts/<slug>.md`, gerados como HTML estático no `npm run build`
(`dist/blog/index.html` e `dist/blog/<slug>.html`) pelo plugin `blog/vite-plugin.ts`.
O HTML não depende de JavaScript, para o Google ler o texto na primeira resposta.
O mesmo plugin gera o `sitemap.xml` (páginas do site + artigos).

No `npm run dev` o blog abre em http://localhost:5173/blog/.

## Novo artigo

1. Crie `blog/posts/<slug>.md`. O nome do arquivo vira o endereço `/blog/<slug>`.
2. Cabeçalho:

   ```
   ---
   title: Título do artigo (o H1)
   seoTitle: Título curto para o Google (opcional, até ~60 caracteres)
   description: Resumo de 1 ou 2 frases (até ~155 caracteres), aparece no Google
   date: 2026-12-14
   updated: 2027-01-10 (opcional)
   ---
   ```

3. Corpo em Markdown simples: `##` e `###`, parágrafos, listas `-` e `1.`,
   tabelas `| a | b |`, citação `>`, `**negrito**`, `*itálico*` e `[links](/blog/outro)`.
4. Faça links para outros artigos e não prometa IA no texto.

Páginas fixas do sitemap (início, preços etc.) ficam em `SITE_PAGES`, no plugin.
