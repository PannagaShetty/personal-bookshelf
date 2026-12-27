# Bookshelf

A personal bookshelf for one reader: books being read, a wishlist, and books finished. It's a website made for phones and tablets that installs to the home screen and opens offline.

- Search by title, author or ISBN, using [Open Library](https://openlibrary.org)
- Track pages, pause, finish and read again
- Press and hold a book to edit or delete it
- Private: each reader has a name and passcode
- Runs on Cloudflare's free plan (Workers and D1)

## Run it on your computer

You need Node 22.18 or newer.

```sh
npm install
npm run dev
```

## Put it online

You need a free Cloudflare account. Do this once:

```sh
npm install
npx wrangler login
npm run deploy
```

If this is your own copy of the project, first delete both `database_id` entries from `wrangler.jsonc`; they point at the original's databases. The first deploy then creates yours and writes its ID there (commit that change).

The deploy also sets up the tables and prints the address, such as `https://personal-bookshelf.<your-name>.workers.dev`. To publish later changes, run `npm run deploy` again.

**The first visit sets the shelf up.** It asks for a name, which becomes the title (such as "Asha’s Bookshelf"), and a passcode. Whoever gets there first owns the shelf, so have the reader open the address soon after you deploy. The passcode is stored scrambled, so nobody can look it up. Ten wrong tries lock that visitor out for 15 minutes.

## More than one shelf

A partner or child can have a shelf of their own at the same address, with their own name and passcode. Everyone's books, pages, edits and photos stay private to them. Book details and Open Library covers are saved once and shared, so a book someone has already added is found without asking Open Library again.

Strangers can't create shelves: you open a place first, and it closes once someone takes it.

```sh
npm run shelf list          # whose shelves there are
npm run shelf add           # open a place; the next visitor can tap "Set up a new shelf"
npm run shelf reset Asha    # Asha forgot the passcode: keeps the books, lets them choose a new one
```

After `add` or `reset`, anyone with the address could take the open place (after a reset, that includes the books on it), so do it when the person is ready to fill it in. `npm run shelf:staging` does the same for the test copy.

## Try changes on staging first

Staging is a second copy with its own address, database and passcode. It's called **Test shelf**, and nothing done there reaches the reader's books.

```sh
npm run deploy:staging   # try it on the staging address
npm run deploy           # happy with it? now update the real one
```

`npm run reset:staging` empties the test shelf and brings back its welcome screen.

## Install it on a phone or tablet

- **iPhone or iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Install app** or **Add to Home screen**.

## Back up the books

Cloudflare keeps 7 days of history on the free plan, covers included. To go back to an earlier moment:

```sh
npx wrangler d1 time-travel restore DB --timestamp "2027-01-31T18:00:00Z"
```

For a copy of your own, export the books and readers:

```sh
npx wrangler d1 export DB --remote --table books --table readers --table works --output books.sql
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
