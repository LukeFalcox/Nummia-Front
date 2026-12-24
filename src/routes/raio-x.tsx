import { createFileRoute } from '@tanstack/react-router'
import { XrayPage } from '#/features/xray/xray-page'

export const Route = createFileRoute('/raio-x')({
  // ?exemplo=true mostra o resultado com lançamentos inventados.
  validateSearch: (search): { exemplo?: boolean } =>
    search.exemplo === true ? { exemplo: true } : {},
  component: XrayPage,
})
