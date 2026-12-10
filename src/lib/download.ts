/** Faz o navegador baixar um arquivo gerado na hora (ex.: CSV vindo da API). */
export function downloadFile(
  data: Blob | string,
  filename: string,
  type = 'text/csv',
) {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
