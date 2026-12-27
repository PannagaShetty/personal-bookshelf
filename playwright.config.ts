import { defineConfig, devices } from '@playwright/test'

// Each device gets its own server and database, so they can run side by side. (Browsers block port 4190.)
const DEVICES = [
  { name: 'android phone', port: 4188, use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  { name: 'iphone', port: 4189, use: { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } } },
  { name: 'tablet', port: 4191, use: { ...devices['iPad Mini'], viewport: { width: 834, height: 1112 } } },
]
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  workers: process.env.CI ? 2 : 3,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: process.env.CI ? 1 : 0,
  use: { serviceWorkers: 'block', trace: 'retain-on-failure' },
  // One shelf, one reader: tests on the same device take turns.
  projects: DEVICES.map(({ name, port, use }) => ({ name, workers: 1, use: { ...use, baseURL: `http://localhost:${port}` } })),
  // Started in order; the first one builds the app for all three.
  webServer: DEVICES.map(({ port }, i) => ({
    command: `wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e-${port} && ${i ? '' : 'vite build && '}wrangler dev --port ${port} --inspector-port 0 --persist-to .wrangler/e2e-${port}`,
    env: { CI: '1', CLOUDFLARE_ENV: '' },
    url: `http://localhost:${port}`,
    timeout: 90_000,
  })),
})
