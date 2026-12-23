import ReactDOM from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { getRouter } from './router'
import { initInstall } from './features/install/install-app'
import { captureSignupSource } from './lib/signup-source'
import { initMonitoring, reactErrorHandler } from './lib/monitoring'

initMonitoring()
captureSignupSource()
initInstall()

const router = getRouter()

const rootElement = document.getElementById('app')!

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement, {
    onUncaughtError: reactErrorHandler,
  })
  root.render(<RouterProvider router={router} />)
}
