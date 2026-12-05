import { defineConfig, devices } from '@playwright/test'

/**
 * Testes de ponta a ponta: front (Vite) + Nummia-Back + PostgreSQL + simulador do Asaas.
 *
 * O Playwright sobe o simulador do Asaas e o front. O back-end precisa estar rodando em
 * BACKEND_URL, apontando para o simulador (veja e2e/README.md e .github/workflows/e2e.yml).
 */
const frontUrl = process.env.FRONT_URL ?? 'http://localhost:5173'
const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:8080'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: frontUrl,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PW_CHROMIUM_PATH
          ? { executablePath: process.env.PW_CHROMIUM_PATH }
          : {},
      },
    },
  ],
  webServer: [
    {
      command: 'node e2e/support/asaas-stub.mjs',
      url: 'http://localhost:4010/health',
      reuseExistingServer: !process.env.CI,
      env: { BACKEND_URL: backendUrl },
    },
    {
      command: 'npx vite dev --port 5173 --strictPort',
      url: frontUrl,
      reuseExistingServer: !process.env.CI,
      env: { VITE_API_URL: backendUrl, VITE_USE_MOCKS: 'false' },
    },
  ],
})
