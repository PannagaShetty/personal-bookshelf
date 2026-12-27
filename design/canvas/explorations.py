"""First round: the three shelf directions. Kept for reference; ledges.py now owns the Ledges files.
Running this overwrites Main, Ledges-tablet and canvas.json."""
from shared import *

# A. Ledges: covers stand face-out on wooden ledges against a warm wall
def ledges(t):
    g, big, sm = (40, 304, 210) if t else (20, 224, 148)
    def row(key, name, n, h, prog):
        p = f'<span style="display: block; position: absolute; left: 0; right: 0; bottom: 0; height: 6px; background: rgba(43, 17, 16, 0.6)"><span style="display: block; height: 6px; width: {{{{ b.bar }}}}; background: #FFD37A"></span></span>' if prog else ''
        c = f'<button type="button" aria-label="{{{{ b.label }}}}" onClick="{{{{ b.open }}}}" style="{COVER} flex: none; position: relative; border-radius: 2px; overflow: hidden; box-shadow: 5px 0 12px rgba(74, 25, 18, 0.42)">{img(f"height: {h}px; width: auto; aspect-ratio: {{{{ b.ratio }}}}")}{p}</button>'
        return f'''<section aria-label="{name}"><div style="display: flex; align-items: baseline; gap: 8px; padding: 0 {g}px 10px"><h2 style="margin: 0; font-size: {22 if t else 18}px; font-weight: 700">{name}</h2><span style="font-size: 15px">{{{{ {n} }}}}</span></div>
<div style="display: flex; align-items: flex-end; gap: {22 if t else 14}px; padding: 0 {g}px; overflow-x: auto; scrollbar-width: none">{loop(key, c)}{empty("no"+key.capitalize(), "#3A1513")}</div>
<div aria-hidden="true" style="height: 9px; background: #C98B54"></div><div aria-hidden="true" style="height: 9px; background: #8E5430"></div><div aria-hidden="true" style="height: 12px; background: linear-gradient(rgba(94, 32, 20, 0.34), rgba(94, 32, 20, 0))"></div></section>'''
    return f'''<div style="position: relative; width: 100%; height: 100vh; overflow: hidden; background: #E9A58B; color: #3A1513; font-family: 'Familjen Grotesk', 'Avenir Next', sans-serif">
<main style="height: 100%; box-sizing: border-box; overflow-y: auto; padding: {36 if t else 20}px 0 20px; display: flex; flex-direction: column; gap: {24 if t else 14}px">
<header style="display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 0 {g}px"><h1 style="margin: 0; font-size: {44 if t else 32}px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em">Bookshelf</h1>{search("#3A1513", "#F6C9B4", f"width: {260 if t else 168}px; box-sizing: border-box")}</header>
{row("reading","Reading","nReading",big,True)}{row("want","Want to read","nWant",sm,False)}{row("read","Read","nRead",sm,False)}
</main>{sheet("#FBE3D6","#3A1513","#7A4238","#A93D2A","#F0C4AF","#A93D2A","#FFFFFF",t,"inherit")}</div>'''

# B. Bedside: the current book is the room, everything else waits below
def bedside(t):
    g, h, cols = (48, 440, 6) if t else (20, 318, 3)
    card = f'''<article style="flex: 0 0 {"calc(50% - 4px)" if t else "72%"}; scroll-snap-align: center; display: flex; flex-direction: column; align-items: center; gap: 16px"><button type="button" aria-label="{{{{ b.label }}}}" onClick="{{{{ b.open }}}}" style="{COVER} border-radius: 4px; box-shadow: 0 22px 40px rgba(25, 3, 16, 0.55)">{img(f"height: {h}px; width: auto; aspect-ratio: {{{{ b.ratio }}}}; border-radius: 4px")}</button>
<div style="width: {300 if t else 220}px; display: flex; flex-direction: column; gap: 8px; text-align: center"><span style="font-size: {26 if t else 21}px; line-height: 1.15; font-weight: 600">{{{{ b.title }}}}</span><div style="height: 5px; border-radius: 3px; background: #7E3B58; overflow: hidden"><div style="height: 5px; width: {{{{ b.bar }}}}; background: #FF9C86"></div></div><span style="font-size: 15px; color: #F3C6C4">{{{{ b.place }}}}</span></div></article>'''
    cell = f'<button type="button" aria-label="{{{{ b.label }}}}" onClick="{{{{ b.open }}}}" style="{COVER}">{img("width: 100%; height: auto; aspect-ratio: {{ b.ratio }}; border-radius: 3px; box-shadow: 0 8px 16px rgba(25, 3, 16, 0.4)")}</button>'
    grid = lambda key, name, n: f'''<section style="display: flex; flex-direction: column; gap: 14px"><div style="display: flex; align-items: baseline; justify-content: space-between"><h2 style="margin: 0; font-size: {26 if t else 22}px; font-weight: 600">{name}</h2><span style="font-size: 16px; color: #F3C6C4">{{{{ {n} }}}}</span></div><div style="display: grid; grid-template-columns: repeat({cols}, minmax(0, 1fr)); gap: {24 if t else 14}px; align-items: end">{loop(key, cell, 6)}</div>{empty("no"+key.capitalize(), "#F3C6C4")}</section>'''
    return f'''<div style="position: relative; width: 100%; height: 100vh; overflow: hidden; background: #5B1F3D; color: #FFEDE6; font-family: Literata, Charter, serif">
<main style="height: 100%; overflow-y: auto">
<header style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: {36 if t else 20}px {g}px 22px"><h1 style="margin: 0; font-size: {40 if t else 26}px; line-height: 1.05; font-weight: 600; white-space: nowrap">Reading now</h1>{search("#FFEDE6", "#74304F", f"width: {260 if t else 168}px; box-sizing: border-box")}</header>
<div style="display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; padding: 0 {"48px" if t else "14%"} 34px">{loop("reading", card, 2)}{empty("noReading", "#F3C6C4")}</div>
<div style="background: #431329; padding: 28px {g}px 44px; display: flex; flex-direction: column; gap: 38px">{grid("want","Want to read","nWant")}{grid("read","Read","nRead")}</div>
</main>{sheet("#FFE9E1","#431329","#83445C","#B23A55","#F3CBC5","#B23A55","#FFFFFF",t,"inherit")}</div>'''

# C. Marigold: one shelf at a time, very large covers, thumb-reach tabs
def marigold(t):
    g, cols = (40, 3) if t else (18, 2)
    cell = f'''<button type="button" aria-label="{{{{ b.label }}}}" onClick="{{{{ b.open }}}}" style="{COVER} display: block; width: 100%">{img("width: 100%; height: auto; aspect-ratio: {{ b.ratio }}; border-radius: 10px; box-shadow: 0 6px 0 rgba(122, 62, 0, 0.28)")}<span style="display: block; margin-top: 16px; font-size: 17px; line-height: 1.2; font-weight: 700">{{{{ b.title }}}}</span><span style="display: block; margin-top: 3px; font-size: 14px; line-height: 1.35">{{{{ b.line }}}}</span><sc-if value="{{{{ b.isReading }}}}" hint-placeholder-val="{{{{ false }}}}"><span style="display: block; margin-top: 8px; height: 8px; border-radius: 4px; background: #D8941B; overflow: hidden"><span style="display: block; height: 8px; width: {{{{ b.bar }}}}; background: #33160A"></span></span></sc-if></button>'''
    return f'''<div style="position: relative; width: 100%; height: 100vh; overflow: hidden; background: #F7B733; color: #33160A; font-family: Gabarito, 'Avenir Next', sans-serif">
<main style="height: 100%; box-sizing: border-box; overflow-y: auto; padding: {36 if t else 20}px {g}px 110px">
<header style="display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding-bottom: 22px"><h1 style="margin: 0; font-size: {56 if t else 38}px; line-height: 0.98; font-weight: 800; letter-spacing: -0.02em">{{{{ listName }}}}</h1><span style="font-size: {56 if t else 38}px; line-height: 0.98; font-weight: 800; color: #A8321A">{{{{ listCount }}}}</span></header>
{search("#33160A", "#FFD574", "margin-bottom: 22px")}
<div style="display: grid; grid-template-columns: repeat({cols}, minmax(0, 1fr)); gap: {32 if t else 22}px {28 if t else 16}px; align-items: start">{loop("list", cell, 6)}</div>{empty("noList", "#33160A")}
</main>
<nav aria-label="Shelves" style="position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); width: {460 if t else 354}px; max-width: calc(100% - 28px); box-sizing: border-box; padding: 6px; border-radius: 32px; background: #33160A; display: flex; gap: 4px"><sc-for list="{{{{ tabs }}}}" as="m" hint-placeholder-count="3"><button type="button" aria-pressed="{{{{ m.on }}}}" onClick="{{{{ m.go }}}}" style="flex: 1 1 auto; min-height: 50px; padding: 0 12px; border: 0; border-radius: 26px; background: {{{{ m.bg }}}}; color: {{{{ m.fg }}}}; font: inherit; font-size: 16px; font-weight: 700; white-space: nowrap; cursor: pointer">{{{{ m.name }}}}</button></sc-for></nav>
{sheet("#FFF0CC","#33160A","#75491F","#A8321A","#F5D48D","#A8321A","#FFFFFF",t,"inherit")}</div>'''

D = [("Ledges", ledges, "reading", "Familjen+Grotesk:wght@400;600;700", "#A93D2A #F0C4AF #FFFFFF #3A1513"),
     ("Bedside", bedside, "reading", "Literata:opsz,wght@7..72,400;7..72,600", "#B23A55 #F3CBC5 #FFFFFF #431329"),
     ("Marigold", marigold, "read", "Gabarito:wght@400;600;700;800", "#A8321A #F5D48D #FFFFFF #33160A")]
SIZES = [("phone", 390, 844, False), ("tablet", 834, 1112, True)]
boards, order, notes, x = {}, [], {}, 0
for i, (name, fn, start, font, cols) in enumerate(D):
    on, off, onInk, offInk = cols.split()
    colors = json.dumps(dict(on=on, off=off, onInk=onInk, offInk=offInk))
    notes[f"t{i}"] = dict(x=x, y=-260, text=f"{'ABC'[i]}. {name}", kind="title1", maxW=1304)
    for size, w, h, t in SIZES:
        path = "Main.dc.html" if not order else f"{name}-{size}.dc.html"
        body = fn(t)
        logic = LOGIC % (BOOKS, start, colors)
        if name == "Marigold":  # nav tabs sit on dark brown, sheet buttons on cream
            logic = logic.replace("...tab(k, s.shelf === k), go", "...tab(k, s.shelf === k), bg: s.shelf === k ? '#F7B733' : 'transparent', fg: s.shelf === k ? '#33160A' : '#FFE3A3', go")
        (OUT / path).write_text(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{name}, {size}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={font}&amp;display=swap">
<style>
body{{margin:0}}
input::placeholder{{color:inherit;opacity:.85}}
button:focus-visible,label:focus-within{{outline:3px solid currentColor;outline-offset:2px}}
input:focus{{outline:none}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>{logic}</script>
</body>
</html>
''')
        boards[path] = dict(x=x, y=0, w=w, h=h, title=f"{name}, {size}", expand="fill", is_interactive=True)
        order.append(path); x += w + 80
    x += 160
notes["sample"] = dict(x=0, y=1240, w=390, text="Books and covers come from Open Library. Shelves, dates and page progress are sample data.")
(OUT / "canvas.json").write_text(json.dumps(dict(v=3, createdOnFiles=dict(v=1, at="2026-12-27T06:00:00Z"), title="Bookshelf designs", launch=dict(view="canvas"), pages=[], boards=boards, order=order, notes=notes, designSystems=[]), indent=1))
