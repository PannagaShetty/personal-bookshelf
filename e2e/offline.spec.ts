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
