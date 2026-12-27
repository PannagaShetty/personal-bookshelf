import { defineConfig, devices } from '@playwright/test'

const PORT = 4188
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  workers: 1, // one shelf, one reader
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [
    { name: 'android phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    { name: 'iphone', use: { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } } },
    { name: 'tablet', use: { ...devices['iPad Mini'], viewport: { width: 834, height: 1112 } } },
  ],
  webServer: {
    command: `wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e && vite build && vite preview --port ${PORT} --strictPort`,
    env: { E2E: '1', CI: '1' },
    url: `http://localhost:${PORT}`,
    timeout: 90_000,
  },
})
