import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeEach } from 'vitest'

const { DB, TEST_MIGRATIONS } = env as unknown as { DB: D1Database; TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] }

beforeEach(async () => {
  await applyD1Migrations(DB, TEST_MIGRATIONS)
  await DB.batch(['covers', 'books', 'login_attempts'].map((t) => DB.prepare(`DELETE FROM ${t}`)))
  await DB.prepare("DELETE FROM settings WHERE key = 'tip_seen'").run()
})
