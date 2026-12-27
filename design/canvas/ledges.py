"""Ledges prototype: shelf, search, choose a shelf, add by hand. Run: python3 ledges.py"""
from shared import *

INK, WALL, PALE, ACC, SOFT, TINT, SHEET = "#3A1513", "#E9A58B", "#F6C9B4", "#A93D2A", "#7A4238", "#F0C4AF", "#FBE3D6"
C = [ # id,title,author,pages,year,w,h,blob ("" = no usable cover on Open Library)
("guide","The Guide","R. K. Narayan",223,1958,308,500,"86b6d83bf53f085a2705839c1dd01a43"),
("swami","Swami and Friends","R. K. Narayan",184,1935,293,459,"a0ddd9113b436fed5baa5201199506cc"),
("financial","The Financial Expert","R. K. Narayan",232,1958,2,3,""),
("maneater","The Man-Eater of Malgudi","R. K. Narayan",250,1961,2,3,""),
("bachelor","The Bachelor of Arts","R. K. Narayan",227,1937,2,3,""),
("lefthand","The Left Hand of Darkness","Ursula K. Le Guin",304,1969,302,475,"f05976659efa3fc015243a65aede6da4"),
("hobbit","The Hobbit","J. R. R. Tolkien",310,1937,301,500,"b0c82bd233f66279b987cffb591e1f9e"),
("ponniyin","Ponniyin Selvan","Kalki",0,1999,180,250,"248701f12d3fd210f42f2bb8a329a6e2"),
("remains","The Remains of the Day","Kazuo Ishiguro",253,1989,296,475,"99ddf55549f9e077d6ca020e023c0637"),
]
CAT = json.dumps([dict(zip("id title author pages year w h".split(), c[:7]), src="/_blob/"+c[7] if c[7] else "") for c in C], ensure_ascii=False)

JS = """
const BOOKS = %s;
const CATALOG = %s;
const NAMES = { reading: 'Reading', want: 'Wishlist', read: 'Read' };
const CLOTH = ['#8C2F22', '#2C5A5E', '#6A2C49', '#7A4A12'];
class Component extends DCLogic {
  state = { view: 'shelf', find: false, open: null, pick: null, q: '', at: {}, page: {}, paused: {}, typed: null, edits: {}, gone: {}, menu: null, editing: null, tip: 'new', since: {}, ended: null, added: [], look: '', toast: null, form: { title: '', author: '', pages: '', src: '' }, warn: false, ...%s };
  dress(b) {
    let n = 0; for (const c of b.title) n += c.charCodeAt(0);
    return { ...b, hasCover: !!b.src, noCover: !b.src, cloth: CLOTH[n %% 4], ratio: b.w + ' / ' + b.h, alt: 'Cover of ' + b.title };
  }
  // Tap opens the book; holding it for half a second (or right-clicking) opens the menu.
  hold(id) {
    const stop = () => clearTimeout(this.timer);
    const menu = () => { stop(); this.held = true; this.setState({ menu: id, ended: null, tip: this.state.tip === 'show' ? 'done' : this.state.tip }); };
    return {
      down: (e) => { stop(); this.held = false; this.from = [e.clientX, e.clientY]; if (!e.button) this.timer = setTimeout(menu, 500); },
      move: (e) => { if (this.from && Math.hypot(e.clientX - this.from[0], e.clientY - this.from[1]) > 10) stop(); },
      stop, menu: (e) => { e.preventDefault(); menu(); },
      open: () => { stop(); if (this.held) { this.held = false; return; } this.setState({ open: id, typed: null, ended: null }); },
    };
  }
  componentWillUnmount() { clearTimeout(this.timer); }
  add(book, shelf) {
    const s = this.state, clear = (o, v) => ({ ...o, [book.id]: v });
    this.setState({ at: clear(s.at), page: clear(s.page), paused: clear(s.paused), since: clear(s.since), edits: clear(s.edits), gone: clear(s.gone),
      added: [{ ...book, shelf, page: 0, note: 'Added today' }, ...s.added.filter((b) => b.id !== book.id)], pick: null, toast: { id: book.id, shelf } });
  }
  renderVals() {
    const s = this.state, set = (o) => () => this.setState(o);
    const all = [...s.added, ...BOOKS.filter((b) => !s.added.some((a) => a.id === b.id))].filter((b) => !s.gone[b.id]).map((raw) => {
      const b = { ...raw, ...s.edits[raw.id] };
      const shelf = s.at[b.id] || b.shelf, pages = b.pages || 0;
      const page = shelf === 'read' ? pages : shelf === 'want' ? 0 : Math.min(s.page[b.id] ?? b.page, pages || 9999);
      return { ...this.dress(b), shelf, pages, page, isWant: shelf === 'want', isRead: shelf === 'read', bar: (pages ? Math.round(page / pages * 100) : 0) + '%%',
        label: 'Open ' + b.title, place: pages ? 'Page ' + page + ' of ' + pages : 'Page ' + page, isReading: shelf === 'reading', notReading: shelf !== 'reading', paused: !!s.paused[b.id], active: !s.paused[b.id], hasPages: !!pages, noPages: !pages,
        left: !pages ? 'To add the total pages, hold the book on the shelf' : page >= pages ? 'You’re on the last page' : pages - page === 1 ? '1 page left' : pages - page + ' pages left', of: pages ? 'of ' + pages : '',
        fill: 'calc(15px + (100%% - 30px) * ' + (pages ? page / pages : 0) + ')',
        line: (pages ? pages + ' pages. ' : '') + (shelf === 'reading' && s.paused[b.id] ? 'Paused today' : s.since[b.id] || b.note), ...this.hold(b.id) };
    });
    const has = (b, q) => (b.title + ' ' + b.author).toLowerCase().includes(q.trim().toLowerCase());
    const by = (k) => all.filter((b) => b.shelf === k && has(b, s.q));
    const o = all.find((b) => b.id === s.open);
    const turn = (n, typed = null) => this.setState({ typed, page: { ...s.page, [o.id]: Math.max(0, Math.min(o.pages || 9999, n)) } });
    const start = (note) => this.setState({ at: { ...s.at, [o.id]: 'reading' }, page: { ...s.page, [o.id]: 0 }, paused: { ...s.paused, [o.id]: false }, since: { ...s.since, [o.id]: note }, typed: null });
    const leave = (shelf, note, text) => this.setState({ at: { ...s.at, [o.id]: shelf }, paused: { ...s.paused, [o.id]: false }, since: { ...s.since, [o.id]: note }, open: null, ended: { id: o.id, from: o.shelf, was: !!s.paused[o.id], since: s.since[o.id], text } });
    const m = all.find((b) => b.id === s.menu);
    const ended = s.ended && all.find((b) => b.id === s.ended.id);
    const reading = by('reading').sort((a, b) => a.paused - b.paused);

    const look = s.look.trim();
    const pool = [...CATALOG, ...BOOKS];
    const results = look ? pool.filter((b) => has(b, look)).map((b) => {
      const mine = all.find((m) => m.id === b.id);
      return { ...this.dress(b), facts: [b.year, b.pages ? b.pages + ' pages' : 'Page count missing'].filter(Boolean).join(', '),
        owned: !!mine, free: !mine, where: mine ? NAMES[mine.shelf] : '', addLabel: 'Add ' + b.title, choose: set({ pick: b.id, toast: null }) };
    }) : [];
    const p = results.find((b) => b.id === s.pick);
    const put = (k) => () => this.add(pool.find((b) => b.id === p.id), k);
    const shown = all.find((b) => b.id === s.editing);
    const f = s.form, field = (k) => (e) => this.setState({ form: { ...f, [k]: e.target.value }, warn: false });
    const last = s.toast && all.find((b) => b.id === s.toast.id);
    return {
      onShelf: s.view === 'shelf', onAdd: s.view === 'add', onHand: s.view === 'hand',
      reading, want: by('want'), read: by('read'),
      nReading: by('reading').length, nWant: by('want').length, nRead: by('read').length,
      noReading: !by('reading').length, noWant: !by('want').length, noRead: !by('read').length,
      q: s.q, type: (e) => this.setState({ q: e.target.value }), finding: s.find, notFinding: !s.find,
      startFind: set({ find: true }), stopFind: set({ find: false, q: '' }),
      goAdd: set({ ended: null, view: 'add', look: '', toast: null, q: '', find: false }), goShelf: set({ view: 'shelf', pick: null, toast: null, editing: null, warn: false, tip: s.tip === 'new' && s.added.length ? 'show' : s.tip }),
      hasTip: s.tip === 'show' && !s.ended && !s.open && !s.menu, gotTip: set({ tip: 'done' }), goBack: set({ view: 'add', warn: false }),
      isOpen: !!o && o.notReading, isTrack: !!o && o.isReading, o: o || {}, close: set({ open: null }),
      begin: () => start('Started today'), again: () => start('Reading again from today'),
      already: () => leave('read', 'Already read', 'Moved ' + o.title + ' to Read'),
      less: () => turn(o.page - 1), more: () => turn(o.page + 1), slide: (e) => turn(+e.target.value),
      pageText: s.typed ?? String(o ? o.page : 0), untype: set({ typed: null }),
      typePage: (e) => { const d = e.target.value.replace(/[^0-9]/g, '').slice(0, 4); const n = Math.min(o.pages || 9999, +d); turn(n, d === '' ? '' : String(n)); },
      pause: () => this.setState({ paused: { ...s.paused, [o.id]: true }, open: null }),
      resume: () => this.setState({ paused: { ...s.paused, [o.id]: false } }),
      finish: () => leave('read', 'Finished today', 'Finished ' + o.title),
      hasEnded: !!ended || !!(s.ended && s.ended.deleted), endedText: s.ended ? s.ended.text : '',
      isMenu: !!m, m: m || {}, closeMenu: () => { this.held = false; this.setState({ menu: null }); },
      drop: () => { this.held = false; this.setState({ menu: null, gone: { ...s.gone, [m.id]: true }, ended: { id: m.id, deleted: true, text: 'Deleted ' + m.title } }); },
      edit: () => { this.held = false; this.setState({ menu: null, view: 'edit', editing: m.id, warn: false, form: { title: m.title, author: m.author, pages: m.pages ? String(m.pages) : '', src: m.src } }); },
      onEdit: s.view === 'edit',
      saveEdit: () => {
        if (!f.title.trim()) return this.setState({ warn: true });
        const was = all.find((b) => b.id === s.editing), photo = f.src !== was.src ? { w: 2, h: 3 } : { w: was.w, h: was.h };
        this.setState({ view: 'shelf', editing: null, edits: { ...s.edits, [s.editing]: { title: f.title.trim(), author: f.author.trim(), pages: parseInt(f.pages, 10) || 0, src: f.src, ...photo } } });
      },
      unfinish: () => { if (s.ended.deleted) return this.setState({ gone: { ...s.gone, [s.ended.id]: false }, ended: null }); const { id, from, was, since } = s.ended; this.setState({ at: { ...s.at, [id]: from }, paused: { ...s.paused, [id]: was }, since: { ...s.since, [id]: since }, ended: null }); },
      look: s.look, typeLook: (e) => this.setState({ look: e.target.value, toast: null }), results,
      found: results.length === 1 ? '1 book' : results.length + ' books', hasResults: !!results.length, noMatch: !!look && !results.length, blank: !look, lookText: look,
      goHand: () => this.setState({ view: 'hand', toast: null, warn: false, form: { title: results.length ? '' : look, author: '', pages: '', src: '' } }),
      isPick: !!p, p: p || {}, unpick: set({ pick: null }),
      pickWant: put('want'), pickReading: put('reading'), pickRead: put('read'),
      hasToast: !!last, toastText: last ? 'Added to ' + NAMES[last.shelf] : '',
      undo: () => this.setState({ gone: { ...s.gone, [s.toast.id]: true }, added: s.added.filter((b) => b.id !== s.toast.id), toast: null }),
      f, setTitle: field('title'), setAuthor: field('author'), setPages: field('pages'), warn: s.warn,
      photo: (e) => { const file = e.target.files && e.target.files[0]; if (file) this.setState({ form: { ...f, src: URL.createObjectURL(file) } }); },
      draft: this.dress({ title: f.title || 'Book title', author: f.author || 'Author', src: f.src, ...(shown && shown.src === f.src ? { w: shown.w, h: shown.h } : { w: 2, h: 3 }) }),
      photoText: f.src ? 'Change cover' : 'Add a cover photo',
      ...Object.fromEntries([['saveWant', 'want'], ['saveReading', 'reading'], ['saveRead', 'read']].map(([name, shelf]) => [name, () => {
        if (!f.title.trim()) return this.setState({ warn: true });
        this.setState({ view: 'shelf', find: false, q: '', tip: s.tip === 'new' ? 'show' : s.tip, added: [{ id: 'own' + Date.now(), title: f.title.trim(), author: f.author.trim(), pages: parseInt(f.pages, 10) || 0, src: f.src, w: 2, h: 3, shelf, page: 0, note: 'Added today' }, ...s.added] });
      }])),
    };
  }
}
"""
def cover(v, h, extra=""):
    """Real cover, or a cloth-bound one with the title when Open Library has none."""
    w, pad = round(h*.667), max(6, round(h*.07))
    return f'''<sc-if value="{{{{ {v}.hasCover }}}}" hint-placeholder-val="{{{{ true }}}}"><img src="{{{{ {v}.src }}}}" alt="{{{{ {v}.alt }}}}" style="display: block; flex: none; height: {h}px; width: auto; aspect-ratio: {{{{ {v}.ratio }}}}; object-fit: cover; border-radius: 2px; {extra}"></sc-if><sc-if value="{{{{ {v}.noCover }}}}" hint-placeholder-val="{{{{ false }}}}"><span role="img" aria-label="{{{{ {v}.alt }}}}" style="display: flex; flex: none; flex-direction: column; justify-content: space-between; box-sizing: border-box; width: {w}px; height: {h}px; padding: {pad}px {pad}px {pad}px {pad+max(4, round(h*.05))}px; border-radius: 2px; background: linear-gradient(90deg, rgba(0,0,0,0.28) 0 {max(3, round(h*.03))}px, rgba(0,0,0,0) {max(3, round(h*.03))}px), {{{{ {v}.cloth }}}}; color: #FFE9DC; overflow: hidden; {extra}"><span style="font-size: {max(10, round(h*.098))}px; line-height: 1.12; font-weight: 700">{{{{ {v}.title }}}}</span><span style="font-size: {max(8, round(h*.062))}px; line-height: 1.15">{{{{ {v}.author }}}}</span></span></sc-if>'''
BTN = "border: 0; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer;"
WOOD = '<div aria-hidden="true" style="height: 9px; background: #C98B54"></div><div aria-hidden="true" style="height: 9px; background: #8E5430"></div><div aria-hidden="true" style="height: 12px; background: linear-gradient(rgba(94, 32, 20, 0.34), rgba(94, 32, 20, 0))"></div>'
def icon(d): return f'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{d}</svg>'
PLUS, LENS, BACK, CROSS, TICK = icon('<path d="M10 4v12M4 10h12"></path>'), icon('<circle cx="9" cy="9" r="5.5"></circle><path d="M13.2 13.2 17 17"></path>'), icon('<path d="M12.5 4 6.5 10l6 6"></path>'), icon('<path d="M5 5l10 10M15 5 5 15"></path>'), icon('<path d="M4.5 10.5 8.5 14.5 15.5 6"></path>')
def round_btn(label, go, ic, bg=PALE, ink=INK): return f'<button type="button" aria-label="{label}" onClick="{{{{ {go} }}}}" style="{BTN} flex: none; display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; padding: 0; border-radius: 23px; background: {bg}; color: {ink}">{ic}</button>'
HEART, BOOK = icon('<path d="M10 16.5S3 12.4 3 7.6A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 7 1.6c0 4.8-7 8.9-7 8.9z"></path>'), icon('<path d="M10 5.5C8 4 5 3.8 2.5 4.2v11C5 14.800 8 15 10 16.500c2-1.500 5-1.700 7.500-1.300v-11C15 3.800 12 4 10 5.500zM10 5.500v11"></path>')
PAUSE, PLAY, MINUS = icon('<path d="M7 4.500v11M13 4.500v11"></path>'), icon('<path d="M6.500 4v12l9-6z"></path>'), icon('<path d="M4 10h12"></path>')
PENCIL, TRASH, LOOP = icon('<path d="M4 16l.8-3.600L13 4.200l2.800 2.800-8.200 8.200z"></path>'), icon('<path d="M3.500 5.500h13M8 5.500V3.500h4v2M5.500 5.500l.700 11h7.600l.700-11M8.500 9v4.500M11.500 9v4.500"></path>'), icon('<path d="M15.800 8A6.200 6.200 0 1 0 16.200 11.500M16.500 4v4.300h-4.300"></path>')
BIG = f"{BTN} display: flex; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box; width: 100%; min-height: 56px; padding: 0 8px; border-radius: 16px; white-space: nowrap;"
SHUT = f'<div style="position: absolute; top: 14px; right: 14px">{round_btn("Close", "close", CROSS, "transparent")}</div>'
HAND_ICON = icon('<path d="M7.500 10.500V4.300a1.400 1.400 0 0 1 2.800 0V9l4.200.900a2 2 0 0 1 1.500 2.300l-.700 3.300a2.500 2.500 0 0 1-2.400 2H9.800a3 3 0 0 1-2.300-1.100L4 12.300a1.300 1.300 0 0 1 1.900-1.800l1.600 1.300"></path>')
TIP = f'<sc-if value="{{{{ hasTip }}}}" hint-placeholder-val="{{{{ false }}}}"><div role="status" style="position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); box-sizing: border-box; width: calc(100% - 32px); max-width: 460px; padding: 14px 12px 14px 18px; border-radius: 22px; background: {SHEET}; box-shadow: 0 10px 28px rgba(43, 14, 12, 0.45); display: flex; align-items: center; gap: 12px">{HAND_ICON}<span style="flex: 1; min-width: 0; font-size: 17px; line-height: 1.25; font-weight: 600; text-wrap: balance">Hold a book to edit or delete it</span><button type="button" onClick="{{{{ gotTip }}}}" style="{BTN} flex: none; height: 44px; padding: 0 18px; border-radius: 22px; background: {ACC}; color: #FFFFFF">Got it</button></div></sc-if>'
def hold_menu(t):
    """Press and hold a book: it lifts off the shelf above its two options."""
    row = f"{BTN} display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 58px; padding: 0 20px; background: none; font-size: 18px; text-align: left;"
    return f'''<sc-if value="{{{{ isMenu }}}}" hint-placeholder-val="{{{{ false }}}}"><button type="button" aria-label="Close" onClick="{{{{ closeMenu }}}}" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: rgba(43, 14, 12, 0.7); cursor: pointer"></button><section aria-label="Book options" style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 280px; display: flex; flex-direction: column; align-items: center; gap: 22px">{cover("m", 340 if t else 290, "box-shadow: 0 24px 44px rgba(20, 6, 5, 0.6);")}<div style="width: 100%; border-radius: 18px; background: {SHEET}; overflow: hidden"><button type="button" onClick="{{{{ drop }}}}" style="{row} color: #A3200F">Delete from shelf{TRASH}</button><div aria-hidden="true" style="height: 1px; background: #E3B7A3"></div><button type="button" onClick="{{{{ edit }}}}" style="{row} color: {INK}">Edit book details{PENCIL}</button></div></section></sc-if>'''
def other_sheets():
    """Wishlist: Already Read, Start Reading. Read: Read Again."""
    return f'''{about("o", "line")}<sc-if value="{{{{ o.isWant }}}}" hint-placeholder-val="{{{{ true }}}}"><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px"><button type="button" onClick="{{{{ already }}}}" style="{BIG} background: none; border: 2px solid {INK}; color: {INK}">{TICK}Already Read</button><button type="button" onClick="{{{{ begin }}}}" style="{BIG} background: #FFD37A; color: {INK}">{BOOK}Start Reading</button></div></sc-if><sc-if value="{{{{ o.isRead }}}}" hint-placeholder-val="{{{{ false }}}}"><button type="button" onClick="{{{{ again }}}}" style="{BIG} background: #FFD37A; color: {INK}">{LOOP}Read Again</button></sc-if>{SHUT}'''
def tracker():
    """Reading sheet: the page, Pause Reading, Finish Reading. Nothing else."""
    big = f"{BTN} display: flex; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box; min-height: 56px; padding: 0 8px; border-radius: 16px; white-space: nowrap;"
    alt = lambda go, ic, text: f'<button type="button" onClick="{{{{ {go} }}}}" style="{big} width: 100%; background: none; border: 2px solid {INK}; color: {INK}">{ic}{text}</button>'
    return f'''{about("o", "line")}<div style="display: flex; flex-direction: column; gap: 10px; padding: 18px 16px 10px; border-radius: 18px; background: #F6CDB9">
<div style="display: flex; align-items: center; justify-content: space-between; gap: 10px">{round_btn("Back one page", "less", MINUS, SHEET)}<div style="display: flex; align-items: baseline; justify-content: center; gap: 8px"><label for="page" style="font-size: 17px">Page</label><input id="page" type="text" inputmode="numeric" autocomplete="off" value="{{{{ pageText }}}}" onChange="{{{{ typePage }}}}" onBlur="{{{{ untype }}}}" style="box-sizing: border-box; width: 96px; height: 58px; padding: 0; border: 0; border-radius: 12px; background: {SHEET}; color: {INK}; font: inherit; font-size: 42px; font-weight: 700; text-align: center"><span style="font-size: 17px; white-space: nowrap">{{{{ o.of }}}}</span></div>{round_btn("Forward one page", "more", PLUS, SHEET)}</div>
<sc-if value="{{{{ o.hasPages }}}}" hint-placeholder-val="{{{{ true }}}}"><input id="slide" class="slide" type="range" aria-label="Drag to your page" min="0" max="{{{{ o.pages }}}}" step="1" value="{{{{ o.page }}}}" onChange="{{{{ slide }}}}" style="--fill: {{{{ o.fill }}}}"></sc-if>
<p style="margin: 0; padding-bottom: 4px; font-size: 15px; line-height: 1.35; text-align: center">{{{{ o.left }}}}</p></div>
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px"><sc-if value="{{{{ o.active }}}}" hint-placeholder-val="{{{{ true }}}}">{alt("pause", PAUSE, "Pause Reading")}</sc-if><sc-if value="{{{{ o.paused }}}}" hint-placeholder-val="{{{{ false }}}}">{alt("resume", PLAY, "Resume Reading")}</sc-if><button type="button" onClick="{{{{ finish }}}}" style="{big} background: {ACC}; color: #FFFFFF">{TICK}Finish Reading</button></div>
{SHUT}'''
def add_buttons(kind):
    """One clear main action, then two alternatives that each look different."""
    base = f"{BTN} display: flex; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box; border-radius: 16px; white-space: nowrap;"
    return f'''<div style="display: flex; flex-direction: column; gap: 12px"><button type="button" onClick="{{{{ {kind}Want }}}}" style="{base} width: 100%; min-height: 58px; background: {ACC}; color: #FFFFFF; font-size: 19px">{HEART}Add to Wishlist</button><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px"><button type="button" onClick="{{{{ {kind}Reading }}}}" style="{base} min-height: 52px; padding: 0 8px; background: #FFD37A; color: {INK}">{BOOK}Start Reading</button><button type="button" onClick="{{{{ {kind}Read }}}}" style="{base} min-height: 52px; padding: 0 8px; background: none; border: 2px solid {INK}; color: {INK}">{TICK}Already Read</button></div></div>'''
def panel(t, flag, close, label, inner):
    pos = "left: 50%; top: 50%; transform: translate(-50%, -50%); width: 560px; border-radius: 24px" if t else "left: 0; right: 0; bottom: 0; border-radius: 24px 24px 0 0"
    return f'''<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ false }}}}"><button type="button" aria-label="Close" onClick="{{{{ {close} }}}}" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: rgba(43, 14, 12, 0.55); cursor: pointer"></button><section aria-label="{label}" style="position: absolute; {pos}; box-sizing: border-box; padding: 24px 20px 24px; background: {SHEET}; display: flex; flex-direction: column; gap: 20px">{inner}</section></sc-if>'''
def about(v, line): return f'<div style="display: flex; gap: 18px; align-items: flex-end">{cover(v, 168, "box-shadow: 0 10px 20px rgba(43, 14, 12, 0.35);")}<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px"><h2 style="margin: 0; font-size: 25px; line-height: 1.12; text-wrap: balance">{{{{ {v}.title }}}}</h2><p style="margin: 0; font-size: 16px">{{{{ {v}.author }}}}</p><p style="margin: 0; font-size: 14px; color: {SOFT}">{{{{ {v}.{line} }}}}</p></div></div>'

def shelf(t):
    g, big, sm = (40, 304, 210) if t else (20, 224, 148)
    def row(key, name, n, h, prog):
        p = '<span style="display: block; position: absolute; left: 0; right: 0; bottom: 0; height: 6px; background: rgba(43, 17, 16, 0.6)"><span style="display: block; height: 6px; width: {{ b.bar }}; background: #FFD37A"></span></span>' if prog else ''
        if prog: p = f'<sc-if value="{{{{ b.active }}}}" hint-placeholder-val="{{{{ true }}}}">{p}</sc-if><sc-if value="{{{{ b.paused }}}}" hint-placeholder-val="{{{{ false }}}}"><span style="position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 6px; height: 36px; background: {INK}; color: #FFE9DC; font-size: 15px; font-weight: 600">{PAUSE}Paused</span></sc-if>'
        c = f'<button type="button" class="hold" aria-label="{{{{ b.label }}}}" onClick="{{{{ b.open }}}}" onPointerDown="{{{{ b.down }}}}" onPointerMove="{{{{ b.move }}}}" onPointerUp="{{{{ b.stop }}}}" onPointerCancel="{{{{ b.stop }}}}" onPointerLeave="{{{{ b.stop }}}}" onContextMenu="{{{{ b.menu }}}}" style="{COVER} flex: none; position: relative; border-radius: 2px; overflow: hidden; box-shadow: 5px 0 12px rgba(74, 25, 18, 0.42)">{cover("b", h)}{p}</button>'
        return f'''<section aria-label="{name}"><div style="display: flex; align-items: baseline; gap: 8px; padding: 0 {g}px 10px"><h2 style="margin: 0; font-size: {22 if t else 18}px; font-weight: 700">{name}</h2><span style="font-size: 15px">{{{{ {n} }}}}</span></div><div style="display: flex; align-items: flex-end; gap: {22 if t else 14}px; padding: 0 {g}px; overflow-x: auto; scrollbar-width: none">{loop(key, c)}{empty("no"+key.capitalize(), INK)}</div>{WOOD}</section>'''
    h1 = f'<h1 style="margin: 0; flex: 1; font-size: {44 if t else 34}px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em">Bookshelf</h1>'
    addb = f'<button type="button" onClick="{{{{ goAdd }}}}" style="{BTN} flex: none; display: flex; align-items: center; gap: 6px; height: 46px; padding: 0 18px 0 14px; border-radius: 23px; background: {ACC}; color: #FFFFFF">{PLUS}Add</button>'
    field = search(INK, PALE, "box-sizing: border-box; " + ("width: 240px" if t else "flex: 1; min-width: 0"))
    head = h1 + field + addb if t else f'<sc-if value="{{{{ notFinding }}}}" hint-placeholder-val="{{{{ true }}}}">{h1}{round_btn("Find a book on your shelves", "startFind", LENS)}{addb}</sc-if><sc-if value="{{{{ finding }}}}" hint-placeholder-val="{{{{ false }}}}">{field}{round_btn("Stop searching", "stopFind", CROSS)}</sc-if>'
    ended = f'<sc-if value="{{{{ hasEnded }}}}" hint-placeholder-val="{{{{ false }}}}"><div role="status" style="position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); box-sizing: border-box; width: calc(100% - 32px); max-width: 460px; min-height: 60px; padding: 8px 8px 8px 20px; border-radius: 30px; background: {INK}; color: #FFE9DC; display: flex; align-items: center; gap: 8px">{TICK}<span style="flex: 1; min-width: 0; font-size: 16px; line-height: 1.2">{{{{ endedText }}}}</span><button type="button" onClick="{{{{ unfinish }}}}" style="{BTN} flex: none; height: 44px; padding: 0 18px; border-radius: 22px; background: {PALE}; color: {INK}">Undo</button></div></sc-if>'
    return f'''<sc-if value="{{{{ onShelf }}}}" hint-placeholder-val="{{{{ true }}}}"><main style="height: 100%; box-sizing: border-box; overflow-y: auto; padding: {36 if t else 20}px 0 {18 if t else 16}px; display: flex; flex-direction: column; gap: {24 if t else 14}px"><header style="display: flex; align-items: center; gap: {16 if t else 10}px; padding: 0 {g}px">{head}</header>{row("reading","Reading","nReading",big,True)}{row("want","Wishlist","nWant",sm,False)}{row("read","Read","nRead",sm,False)}</main>{panel(t, "isOpen", "close", "Book details", other_sheets())}{panel(t, "isTrack", "close", "Reading tracker", tracker())}{hold_menu(t)}{ended}{TIP}</sc-if>'''

def add(t):
    g = 40 if t else 20
    top = f'<header style="display: flex; align-items: center; gap: 12px">{round_btn("Back to your shelves", "goShelf", BACK)}<h1 style="margin: 0; font-size: {40 if t else 30}px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em">Add a book</h1></header>'
    field = f'<label style="display: flex; align-items: center; gap: 12px; flex: none; height: 54px; padding: 0 18px; border-radius: 27px; background: {SHEET}">{LENS}<input id="look" type="search" aria-label="Search for a book to add" placeholder="Title, author or ISBN" value="{{{{ look }}}}" onChange="{{{{ typeLook }}}}" style="flex: 1; min-width: 0; width: 100%; border: 0; background: none; color: inherit; font: inherit; font-size: 18px"></label>'
    item = f'''<li style="display: flex; flex-direction: column; justify-content: flex-end"><div style="display: flex; align-items: flex-end; gap: 12px"><div style="flex: none; width: 78px">{cover("b", 112, "box-shadow: 4px 0 10px rgba(74, 25, 18, 0.4);")}</div><div style="flex: 1; min-width: 0; padding-bottom: 10px; display: flex; flex-direction: column; gap: 3px"><h2 style="margin: 0; font-size: 18px; line-height: 1.15; font-weight: 700">{{{{ b.title }}}}</h2><p style="margin: 0; font-size: 15px; line-height: 1.3">{{{{ b.author }}}}</p><p style="margin: 0; font-size: 14px; line-height: 1.3">{{{{ b.facts }}}}</p></div><sc-if value="{{{{ b.free }}}}" hint-placeholder-val="{{{{ true }}}}"><button type="button" aria-label="{{{{ b.addLabel }}}}" onClick="{{{{ b.choose }}}}" style="{BTN} flex: none; height: 44px; margin-bottom: 10px; padding: 0 18px; border-radius: 22px; background: {ACC}; color: #FFFFFF">Add</button></sc-if><sc-if value="{{{{ b.owned }}}}" hint-placeholder-val="{{{{ false }}}}"><span style="flex: none; display: flex; align-items: center; gap: 4px; height: 44px; margin-bottom: 10px; font-size: 15px; font-weight: 600">{TICK}{{{{ b.where }}}}</span></sc-if></div><div aria-hidden="true" style="height: 5px; background: #C98B54"></div><div aria-hidden="true" style="height: 4px; background: #8E5430"></div></li>'''
    hand = lambda text: f'<button type="button" onClick="{{{{ goHand }}}}" style="{BTN} align-self: flex-start; min-height: 48px; padding: 0 20px; border-radius: 24px; background: {PALE}; color: {INK}">{text}</button>'
    toast = f'''<sc-if value="{{{{ hasToast }}}}" hint-placeholder-val="{{{{ false }}}}"><div role="status" style="position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); box-sizing: border-box; width: calc(100% - 32px); max-width: 460px; padding: 8px 8px 8px 20px; border-radius: 30px; background: {INK}; color: #FFE9DC; display: flex; align-items: center; gap: 4px"><span style="flex: 1; min-width: 0; font-size: 16px; line-height: 1.2">{{{{ toastText }}}}</span><button type="button" onClick="{{{{ undo }}}}" style="{BTN} height: 44px; padding: 0 12px; background: none; color: #FFE9DC; text-decoration: underline; text-underline-offset: 3px">Undo</button><button type="button" onClick="{{{{ goShelf }}}}" style="{BTN} height: 44px; padding: 0 16px; border-radius: 22px; background: {PALE}; color: {INK}">See shelf</button></div></sc-if>'''
    where = f'{add_buttons("pick")}<button type="button" onClick="{{{{ unpick }}}}" style="{BTN} min-height: 44px; background: none; color: {INK}">Cancel</button>'
    return f'''<sc-if value="{{{{ onAdd }}}}" hint-placeholder-val="{{{{ false }}}}"><main style="height: 100%; box-sizing: border-box; overflow-y: auto; padding: {36 if t else 20}px {g}px 108px; display: flex; flex-direction: column; gap: 18px">{top}{field}
<sc-if value="{{{{ hasResults }}}}" hint-placeholder-val="{{{{ true }}}}"><p style="margin: 0; font-size: 15px">{{{{ found }}}}</p><ul style="list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat({2 if t else 1}, minmax(0, 1fr)); gap: {30 if t else 20}px {32 if t else 0}px">{loop("results", item, 5)}</ul><div style="display: flex; flex-direction: column; gap: 10px; padding-top: 10px"><p style="margin: 0; font-size: 17px; font-weight: 600">Not the one?</p>{hand("Add it by hand")}</div></sc-if>
<sc-if value="{{{{ noMatch }}}}" hint-placeholder-val="{{{{ false }}}}"><div style="padding-top: 20px; display: flex; flex-direction: column; gap: 14px"><h2 style="margin: 0; font-size: 24px; line-height: 1.15; overflow-wrap: anywhere">No match for “{{{{ lookText }}}}”</h2><p style="margin: 0; font-size: 17px; line-height: 1.45">Try the author’s name or a shorter title. You can also add the book yourself.</p>{hand("Add it by hand")}</div></sc-if>
<sc-if value="{{{{ blank }}}}" hint-placeholder-val="{{{{ false }}}}"><div style="padding-top: 8px; display: flex; flex-direction: column; gap: 14px"><p style="margin: 0; font-size: 17px; line-height: 1.45">Start typing and matching books will stand here.</p>{hand("Add one by hand")}</div></sc-if>
</main>{toast}{panel(t, "isPick", "unpick", "Add this book", about("p", "facts") + where)}</sc-if>'''

def book_form(t, flag, name, back, back_label, pages_label, actions):
    inp = lambda i, label, val, fn, mode="text": f'<div style="display: flex; flex-direction: column; gap: 6px"><label for="{i}" style="font-size: 15px; font-weight: 600">{label}</label><input id="{i}" type="text" inputmode="{mode}" autocomplete="off" value="{{{{ {val} }}}}" onChange="{{{{ {fn} }}}}" style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 0; border-radius: 12px; background: {SHEET}; color: {INK}; font: inherit; font-size: 17px"></div>'
    return f'''<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ false }}}}"><main style="height: 100%; box-sizing: border-box; overflow-y: auto; padding: {36 if t else 20}px 0 24px"><header style="display: flex; align-items: center; gap: 12px; padding: 0 {40 if t else 20}px 18px">{round_btn(back_label, back, BACK)}<h1 style="margin: 0; font-size: {40 if t else 30}px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em">{name}</h1></header>
<div style="display: flex; align-items: flex-end; justify-content: center; gap: 20px; padding: 0 20px">{cover("draft", 260 if t else 186, "box-shadow: 5px 0 12px rgba(74, 25, 18, 0.42);")}<label style="position: relative; display: flex; align-items: center; min-height: 44px; margin-bottom: 14px; padding: 0 16px; border-radius: 22px; background: {PALE}; font-size: 16px; font-weight: 600; cursor: pointer; overflow: hidden">{{{{ photoText }}}}<input id="photo" type="file" accept="image/*" onChange="{{{{ photo }}}}" style="position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer"></label></div>{WOOD}
<div style="box-sizing: border-box; max-width: 600px; margin: 0 auto; padding: 8px 20px 0; display: flex; flex-direction: column; gap: 14px">{inp("title","Title","f.title","setTitle")}<sc-if value="{{{{ warn }}}}" hint-placeholder-val="{{{{ false }}}}"><p role="alert" style="margin: -6px 0 0; font-size: 15px; font-weight: 600">Give the book a title first.</p></sc-if><div style="display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px">{inp("author","Author","f.author","setAuthor")}{inp("pages",pages_label,"f.pages","setPages","numeric")}</div>
<div style="padding-top: 6px">{actions}</div></div></main></sc-if>'''

def by_hand(t): return book_form(t, "onHand", "Add by hand", "goBack", "Back to search", "Total pages", add_buttons("save"))
def edit_page(t): return book_form(t, "onEdit", "Edit book details", "goShelf", "Back without saving", "Total pages", f'<button type="button" onClick="{{{{ saveEdit }}}}" style="{BIG} background: {ACC}; color: #FFFFFF; font-size: 18px">Save changes</button>')

HAND = dict(view="hand", form=dict(title="Waiting for the Mahatma", author="R. K. Narayan", pages="256", src=""))
GUIDE = dict(json.loads(CAT)[0], shelf="want", page=0, note="Added today")
BOARDS = [ # path, title, tablet, start state
 ("Main", "Ledges, phone", False, {}), ("Ledges-tablet", "Ledges, tablet", True, {}),
 ("Add-search-phone", "1. Search", False, dict(view="add", look="narayan")),
 ("Add-choose-phone", "2. Add the book", False, dict(view="add", look="narayan", pick="guide")),
 ("Add-done-phone", "3. Added", False, dict(view="add", look="narayan", added=[GUIDE], toast=dict(id="guide", shelf="want"))),
 ("Add-by-hand-phone", "Or add by hand", False, HAND),
 ("Add-search-tablet", "Search, tablet", True, dict(view="add", look="narayan")),
 ("Track-phone", "Update your page", False, dict(open="piranesi")),
 ("Track-paused-phone", "After Pause Reading", False, dict(paused=dict(piranesi=True))),
 ("Track-resume-phone", "Opening a paused book", False, dict(open="piranesi", paused=dict(piranesi=True))),
 ("Track-finished-phone", "After Finish Reading", False, dict(at=dict(piranesi="read"), since=dict(piranesi="Finished today"), ended={"id": "piranesi", "from": "reading", "was": False, "text": "Finished Piranesi"})),
 ("Track-tablet", "Update your page, tablet", True, dict(open="piranesi")),
 ("Sheet-wishlist-phone", "Wishlist book", False, dict(open="dune")),
 ("Sheet-read-phone", "Finished book", False, dict(open="hailmary")),
 ("Hold-menu-phone", "Hold a book", False, dict(menu="dune")),
 ("Hold-edit-phone", "Edit book details", False, dict(view="edit", editing="dune", form=dict(title="Dune", author="Frank Herbert", pages="604", src=json.loads(BOOKS)[3]["src"]))),
 ("Hold-deleted-phone", "After deleting", False, dict(gone=dict(dune=True), ended=dict(id="dune", deleted=True, text="Deleted Dune"))),
 ("Hold-menu-tablet", "Hold a book, tablet", True, dict(menu="dune")),
 ("Hold-tip-phone", "One-time tip", False, dict(added=[GUIDE], tip="show")),
]
for path, title, t, start in BOARDS:
    w, h = (834, 1112) if t else (390, 844)
    (OUT / f"{path}.dc.html").write_text(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Familjen+Grotesk:wght@400;600;700&amp;display=swap">
<style>
body{{margin:0}}
input::placeholder{{color:inherit;opacity:.85}}
button:focus-visible,label:focus-within,input:focus-visible{{outline:3px solid #3A1513;outline-offset:2px}}
label input:focus-visible{{outline:none}}
.hold,.hold *{{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none}}
.slide{{appearance:none;-webkit-appearance:none;display:block;width:100%;height:44px;margin:0;background:none;cursor:pointer;touch-action:pan-y}}
.slide::-webkit-slider-runnable-track{{height:12px;border-radius:6px;background:linear-gradient(#A93D2A,#A93D2A) 0/var(--fill) 100% no-repeat #FBE3D6}}
.slide::-webkit-slider-thumb{{-webkit-appearance:none;width:30px;height:30px;margin-top:-9px;border:4px solid #FBE3D6;border-radius:50%;background:#A93D2A;box-shadow:0 2px 6px rgba(43,14,12,.4)}}
.slide::-moz-range-track{{height:12px;border-radius:6px;background:linear-gradient(#A93D2A,#A93D2A) 0/var(--fill) 100% no-repeat #FBE3D6}}
.slide::-moz-range-thumb{{box-sizing:border-box;width:30px;height:30px;border:4px solid #FBE3D6;border-radius:50%;background:#A93D2A}}
</style>
</helmet>
<div style="position: relative; width: 100%; height: 100vh; overflow: hidden; background: {WALL}; color: {INK}; font-family: 'Familjen Grotesk', 'Avenir Next', sans-serif">
{shelf(t)}
{add(t)}
{by_hand(t)}
{edit_page(t)}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>{JS % (BOOKS, CAT, json.dumps(start, ensure_ascii=False))}</script>
</body>
</html>
''')
# canvas.json: add the new rows, keep everything already there
idx = json.loads((OUT / "canvas.json").read_text())
for note, text, y, row in (("add", "Ledges: add a book", 1780, BOARDS[2:7]), ("track", "Ledges: track your reading", 3240, BOARDS[7:12]), ("sheets", "Ledges: other book sheets", 4700, BOARDS[12:14]), ("hold", "Ledges: hold a book", 5900, BOARDS[14:])):
    x = 0
    for path, title, t, _ in row:
        w, h = (834, 1112) if t else (390, 844)
        f = f"{path}.dc.html"
        idx["boards"].setdefault(f, dict(x=x, y=y, w=w, h=h, title=title, expand="fill", is_interactive=True))
        if f not in idx["order"]: idx["order"].append(f)
        x += w + 80
    idx["notes"].setdefault(note, dict(x=0, y=y - 260, text=text, kind="title1", maxW=x - 80))
(OUT / "canvas.json").write_text(json.dumps(idx, indent=1, ensure_ascii=False))
