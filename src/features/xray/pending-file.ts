/** Arquivo solto na página inicial, a caminho de /raio-x. Vive só na memória da aba. */
let pending: File | null = null

export function setPendingFile(file: File) {
  pending = file
}

export function peekPendingFile(): File | null {
  return pending
}

export function clearPendingFile() {
  pending = null
}
