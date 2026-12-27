import { expect, test } from '@playwright/test'
import { addBook, openShelf, seeShelf } from './helpers'

test.use({ serviceWorkers: 'allow' })
test.skip(({ browserName }) => browserName !== 'chromium', 'Playwright can only test service workers in Chromium')

test('the shelf opens offline, covers included, and says so when a change can’t be saved', async ({ page, context }) => {
  await openShelf(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await addBook(page, 'narayan', 'The Guide', 'Start Reading')
  await seeShelf(page)
  const cover = page.getByRole('button', { name: 'Open The Guide' }).locator('img')
  await expect(cover).toHaveAttribute('src', /^\/api\//)
  await expect(cover).not.toHaveClass(/loading/)
  await context.setOffline(true)
  await page.reload()
  await expect(cover).toBeVisible()
  await expect(cover).not.toHaveClass(/loading/)
  await page.getByRole('button', { name: 'Open The Guide' }).click()
  await page.getByRole('button', { name: 'Pause Reading' }).click()
  await expect(page.getByText(/You’re offline/)).toBeVisible()
  await context.setOffline(false)
})

test('a new version waits for the shelf instead of wiping a half-filled form', async ({ page }) => {
  await openShelf(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByRole('button', { name: 'Add your first book' }).click()
  await page.getByRole('button', { name: 'Add one by hand' }).click()
  await page.getByLabel('Title', { exact: true }).fill('My diary')
  await page.evaluate(() => { Object.assign(window, { sameVisit: true }) })
  const sameVisit = () => page.evaluate(() => 'sameVisit' in window)
  const putAway = () => page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })

  await page.evaluate(async () => {
    const swapped = new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok))
    await navigator.serviceWorker.register('/sw.js?new-version')
    await swapped
  })
  await page.waitForTimeout(1000)
  await putAway()
  await page.waitForTimeout(500)
  expect(await sameVisit()).toBe(true)
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('My diary')

  await page.getByRole('button', { name: 'Add to Wishlist' }).click()
  await expect(page.getByRole('region', { name: 'Wishlist' })).toBeVisible()
  await putAway()
  await expect.poll(() => sameVisit().catch(() => true)).toBe(false)
})
