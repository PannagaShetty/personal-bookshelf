"""Sample books and markup helpers shared by the artboard scripts."""
import json
from pathlib import Path
OUT = Path(__file__).parent / "project"
B = [ # id,title,author,pages,shelf,page,note,w,h,blob
("piranesi","Piranesi","Susanna Clarke",272,"reading",148,"Started 12 December",353,500,"a461b6727977541500858abf29e8bc8e"),
("pachinko","Pachinko","Min Jin Lee",560,"reading",96,"Started 20 December",333,500,"7a57af0ddd70f7a45e4065e99e03945a"),
("tomorrow","Tomorrow, and Tomorrow, and Tomorrow","Gabrielle Zevin",418,"want",0,"Added in December",331,500,"77ad763dce5cc8a2b631bfa35e0f80f4"),
("dune","Dune","Frank Herbert",604,"want",0,"Added in November",317,500,"88dfe11f35e5a7131dc8aebf0eb1fc4d"),
("midnight","Midnight’s Children","Salman Rushdie",580,"want",0,"Added in November",322,500,"ff1a8aaa11d1c24d13972d73f3f5bdef"),
("thinking","Thinking, Fast and Slow","Daniel Kahneman",528,"want",0,"Added in October",386,500,"3dd5f9c78dcea75f744b5760614e211c"),
("stoner","Stoner","John Williams",293,"want",0,"Added in October",305,500,"a6ac9a55952dbad25c61939a9be5dcdb"),
("shoedog","Shoe Dog","Phil Knight",376,"want",0,"Added in August",331,500,"23717f4f6bd71f64c54666f384aa4b26"),
("godsmall","The God of Small Things","Arundhati Roy",356,"read",356,"Finished in December",345,500,"612e4c56dba774ccf07381201953f86e"),
("hailmary","Project Hail Mary","Andy Weir",496,"read",496,"Finished in October",325,500,"64b9f80fc28ac11c95516576192f1927"),
("alchemist","The Alchemist","Paulo Coelho",197,"read",197,"Finished in September",192,291,"9004824807450fd1bbad5315885b3053"),
("malgudi","Malgudi Days","R. K. Narayan",246,"read",246,"Finished in July",306,500,"f19cf27bd7440f55d4c652beacba8952"),
("sapiens","Sapiens","Yuval Noah Harari",456,"read",456,"Finished in May",326,500,"b3fbd7d22fe53c0dcc01ae81a36f06ea"),
("atomic","Atomic Habits","James Clear",323,"read",323,"Finished in February",369,500,"57c13fa0dd1123a3390f899dd28d79c6"),
]
BOOKS = json.dumps([dict(zip("id title author pages shelf page note w h".split(), b[:9]), src="/_blob/"+b[9]) for b in B], ensure_ascii=False)

LOGIC = """
const BOOKS = %s;
const NAMES = { reading: 'Reading', want: 'Want to read', read: 'Read' };
class Component extends DCLogic {
  state = { shelf: '%s', open: null, q: '', at: {}, page: {} };
  renderVals() {
    const T = %s, s = this.state;
    const all = BOOKS.map((b) => {
      const shelf = s.at[b.id] || b.shelf;
      const page = shelf === 'read' ? b.pages : shelf === 'want' ? 0 : (s.page[b.id] ?? b.page);
      const pct = Math.round(page / b.pages * 100);
      return { ...b, shelf, page, pct, bar: pct + '%%', ratio: b.w + ' / ' + b.h, alt: 'Cover of ' + b.title,
        label: 'Open ' + b.title, place: 'Page ' + page + ' of ' + b.pages, isReading: shelf === 'reading',
        line: b.shelf === shelf ? b.note : 'Moved just now', open: () => this.setState({ open: b.id }) };
    });
    const q = s.q.trim().toLowerCase();
    const hit = all.filter((b) => (b.title + ' ' + b.author).toLowerCase().includes(q));
    const by = (k) => hit.filter((b) => b.shelf === k);
    const o = all.find((b) => b.id === s.open);
    const step = (n) => () => this.setState({ page: { ...s.page, [o.id]: Math.max(0, Math.min(o.pages, o.page + n)) } });
    const keys = ['reading', 'want', 'read'];
    const tab = (k, on) => ({ k, name: NAMES[k], n: by(k).length, on, bg: on ? T.on : T.off, fg: on ? T.onInk : T.offInk });
    return {
      reading: by('reading'), want: by('want'), read: by('read'), list: by(s.shelf), listName: NAMES[s.shelf], listCount: by(s.shelf).length,
      noReading: !by('reading').length, noWant: !by('want').length, noRead: !by('read').length, hasReading: !!by('reading').length, noList: !by(s.shelf).length,
      nReading: by('reading').length, nWant: by('want').length, nRead: by('read').length, total: all.length,
      tabs: keys.map((k) => ({ ...tab(k, s.shelf === k), go: () => this.setState({ shelf: k }) })),
      q: s.q, type: (e) => this.setState({ q: e.target.value }),
      isOpen: !!o, o: o || {}, close: () => this.setState({ open: null }),
      moves: o ? keys.map((k) => ({ ...tab(k, o.shelf === k), go: () => this.setState({ at: { ...s.at, [o.id]: k } }) })) : [],
      less: o ? step(-10) : null, more: o ? step(10) : null,
    };
  }
}
"""
COVER = 'border: 0; padding: 0; background: none; cursor: pointer; color: inherit; font: inherit; text-align: left;'
def img(style): return f'<img src="{{{{ b.src }}}}" alt="{{{{ b.alt }}}}" style="display: block; {style}">'
def loop(name, inner, n=4): return f'<sc-for list="{{{{ {name} }}}}" as="b" hint-placeholder-count="{n}">{inner}</sc-for>'
def empty(flag, ink): return f'<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ false }}}}"><p style="margin: 0; padding: 24px 0; font-size: 16px; color: {ink}">No books here.</p></sc-if>'
def search(ink, bg, extra=""):
    return f'''<label style="display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 14px; border-radius: 22px; background: {bg}; color: {ink}; {extra}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="5.5"></circle><path d="M12.2 12.2 16 16"></path></svg><input id="find" type="search" aria-label="Find a book on your shelf" placeholder="Find a book" value="{{{{ q }}}}" onChange="{{{{ type }}}}" style="flex: 1; min-width: 0; width: 100%; border: 0; background: none; color: inherit; font: inherit; font-size: 16px"></label>'''
def sheet(bg, ink, soft, accent, line, btn, btnInk, tablet, font):
    pos = "left: 50%; top: 50%; transform: translate(-50%, -50%); width: 560px; border-radius: 24px" if tablet else "left: 0; right: 0; bottom: 0; border-radius: 24px 24px 0 0"
    return f'''<sc-if value="{{{{ isOpen }}}}" hint-placeholder-val="{{{{ false }}}}">
<button type="button" aria-label="Close book" onClick="{{{{ close }}}}" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: rgba(20, 6, 8, 0.55); cursor: pointer"></button>
<section aria-label="Book details" style="position: absolute; {pos}; box-sizing: border-box; padding: 24px 20px 32px; background: {bg}; color: {ink}; display: flex; flex-direction: column; gap: 22px">
<div style="display: flex; gap: 18px; align-items: flex-end">
<img src="{{{{ o.src }}}}" alt="{{{{ o.alt }}}}" style="display: block; width: 116px; height: auto; aspect-ratio: {{{{ o.ratio }}}}; border-radius: 3px; box-shadow: 0 10px 20px rgba(20, 6, 8, 0.35)">
<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px"><h2 style="margin: 0; font-family: {font}; font-size: 25px; line-height: 1.12; text-wrap: balance">{{{{ o.title }}}}</h2><p style="margin: 0; font-size: 16px">{{{{ o.author }}}}</p><p style="margin: 0; font-size: 14px; color: {soft}">{{{{ o.pages }}}} pages. {{{{ o.line }}}}</p></div>
</div>
<sc-if value="{{{{ o.isReading }}}}" hint-placeholder-val="{{{{ true }}}}"><div style="display: flex; align-items: center; gap: 14px">
<button type="button" aria-label="Back 10 pages" onClick="{{{{ less }}}}" style="width: 48px; height: 48px; border: 0; border-radius: 24px; background: {line}; color: {ink}; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">−10</button>
<div style="flex: 1; display: flex; flex-direction: column; gap: 8px"><span style="font-size: 15px; text-align: center">{{{{ o.place }}}}</span><div style="height: 8px; border-radius: 4px; background: {line}; overflow: hidden"><div style="height: 8px; width: {{{{ o.bar }}}}; background: {accent}"></div></div></div>
<button type="button" aria-label="Forward 10 pages" onClick="{{{{ more }}}}" style="width: 48px; height: 48px; border: 0; border-radius: 24px; background: {btn}; color: {btnInk}; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">+10</button></div></sc-if>
<div style="display: flex; gap: 8px"><sc-for list="{{{{ moves }}}}" as="m" hint-placeholder-count="3"><button type="button" aria-pressed="{{{{ m.on }}}}" onClick="{{{{ m.go }}}}" style="flex: 1 1 auto; min-height: 48px; padding: 0 10px; border: 0; border-radius: 12px; background: {{{{ m.bg }}}}; color: {{{{ m.fg }}}}; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">{{{{ m.name }}}}</button></sc-for></div>
<button type="button" onClick="{{{{ close }}}}" style="min-height: 44px; border: 0; background: none; color: {ink}; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Done</button>
</section></sc-if>'''

