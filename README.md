# Bookshelf

A personal bookshelf for one reader: books being read, a wishlist, and books finished. It's a website made for phones and tablets that installs to the home screen and opens offline.

- Search by title, author or ISBN, using [Open Library](https://openlibrary.org)
- Track pages, pause, finish and read again
- Press and hold a book to edit or delete it
- Private behind one passcode
- Runs on Cloudflare's free plan (Workers and D1)

## Run it on your computer

You need Node 22.18 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars   # the local passcode is in here
npm run dev
```

## Put it online

You need a free Cloudflare account. Do this once:

```sh
npm install
npx wrangler login
npx wrangler secret put PASSCODE   # choose the reader's passcode; say yes to creating the Worker
npm run deploy
```

If this is your own copy of the project, first delete both `database_id` entries from `wrangler.jsonc`; they point at the original's databases. The first deploy then creates yours and writes its ID there (commit that change).

The deploy also sets up the tables and prints the address, such as `https://personal-bookshelf.<your-name>.workers.dev`. To publish later changes, run `npm run deploy` again.

**Choosing a passcode:** use at least 6 characters; three or four random words is better. Ten wrong tries lock that address out for 15 minutes. Running `npx wrangler secret put PASSCODE` again changes it and signs out every device.

## Try changes on staging first

Staging is a second copy with its own address, database and passcode. It's called **Test shelf**, and nothing done there reaches the reader's books.

```sh
npm run deploy:staging   # try it on the staging address
npm run deploy           # happy with it? now update the real one
```

The staging passcode is in `.dev.vars.staging`, which is never committed. On a new computer, create that file with one line: `PASSCODE="your-test-passcode"`.

## Install it on a phone or tablet

- **iPhone or iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Install app** or **Add to Home screen**.

## Back up the books

Cloudflare keeps 7 days of history on the free plan, covers included. To go back to an earlier moment:

```sh
npx wrangler d1 time-travel restore DB --timestamp "2027-01-31T18:00:00Z"
```

For a copy of your own, export the books table:

```sh
npx wrangler d1 export DB --remote --table books --output books.sql
```

That leaves out the pictures, which are too large to load back this way. After loading it into a new database, run `UPDATE books SET cover = NULL` and the app downloads the Open Library covers again; the reader's own photos need adding again. Deleted books stay in the database for 30 days.

## How it's built

| Folder | What's inside |
| --- | --- |
| `src/` | The app (React) |
| `worker/` | The API: sign-in, books and covers (Hono) |
| `shared/` | Rules both sides use, such as what finishing a book changes |
| `migrations/` | Database tables |
| `test/`, `e2e/` | API tests, and browser tests on Chrome and Safari engines |
| `design/` | The original design prototype |

Searches go straight from the phone to Open Library. When a book is added, its cover is copied into the database, so the shelf stays fast and works offline.

```sh
npm test          # rules and API
npm run test:e2e  # the whole app in real browsers (first run: npx playwright install)
```

Book data and covers come from Open Library; covers belong to their publishers.

## Licence

The code is under the [MIT licence](LICENSE). Book covers and book data aren't part of it.
