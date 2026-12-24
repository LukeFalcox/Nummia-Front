import { useState } from 'react'
import { FileUp, Lock } from 'lucide-react'
import { cn } from '#/lib/utils'

/** Área para soltar ou escolher o extrato. O arquivo é lido no aparelho. */
export function StatementDrop({
  onFile,
  className,
}: {
  onFile: (file: File) => void
  className?: string
}) {
  const [over, setOver] = useState(false)

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const file = e.dataTransfer.files.item(0)
        if (file) onFile(file)
      }}
      className={cn(
        'flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-primary/40 bg-card px-6 py-10 text-center transition-colors hover:border-primary hover:bg-accent/40 has-focus-visible:border-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/40',
        over && 'border-primary bg-accent',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary/12 text-primary">
        <FileUp className="size-6" />
      </span>
      <span className="text-lg font-semibold">
        <span className="pointer-coarse:hidden">
          Solte o extrato aqui ou clique para escolher
        </span>
        <span className="hidden pointer-coarse:inline">
          Toque para escolher o extrato
        </span>
      </span>
      <span className="text-sm text-muted-foreground">
        Extrato da conta ou fatura do cartão, em OFX ou CSV, até 2 MB
      </span>
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
        <Lock className="size-3.5 shrink-0" />O arquivo não sai do seu aparelho
      </span>
      <input
        type="file"
        aria-label="Extrato do banco"
        // Sem `accept`: o celular costuma não reconhecer .ofx e deixaria o arquivo apagado.
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}
