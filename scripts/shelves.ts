/** Looks after the readers' shelves: npm run shelf list | add | reset <name>. Use shelf:staging for the test copy. */
import { execFileSync } from 'node:child_process'

const [env = '', command = 'list', ...rest] = process.argv.slice(2)
const name = rest.join(' ')
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`

interface Row { id: number; name: string; open: number; books: number }
function sql(command: string): Row[] {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--remote', `--env=${env === 'staging' ? env : ''}`, '--json', '--yes', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  return (JSON.parse(out) as { results: Row[] }[])[0]!.results
}
const list = () => sql('SELECT id, name, hash IS NULL AS open, (SELECT COUNT(*) FROM books WHERE reader_id = readers.id AND deleted_at IS NULL) AS books FROM readers ORDER BY id')
const stop = (why: string) => { console.error(why); process.exit(1) }

const shelves = list()
const open = shelves.find((s) => s.open)
const waiting = 'A shelf is already waiting to be set up. Have someone open the address and fill it in first.'

if (command === 'list') {
  for (const s of shelves) console.log(`${s.name || '(new shelf)'}: ${s.books} books${s.open ? ', waiting to be set up' : ''}`)
} else if (command === 'add') {
  if (open) stop(waiting)
  sql('INSERT INTO readers DEFAULT VALUES')
  console.log('Ready. The next person to open the address can tap “Set up a new shelf”.')
} else if (command === 'reset') {
  const reader = shelves.find((s) => !s.open && s.name.toLowerCase() === name.toLowerCase())
  if (!reader) stop(`No shelf called “${name}”. Try: npm run shelf list`)
  if (open) stop(waiting)
  sql(`UPDATE readers SET salt = NULL, hash = NULL WHERE id = ${reader!.id} AND name = ${quote(reader!.name)}`)
  console.log(`${reader!.name} is signed out everywhere and can now choose a new passcode. The books are safe.`)
} else stop('Use: npm run shelf list | add | reset <name>')
