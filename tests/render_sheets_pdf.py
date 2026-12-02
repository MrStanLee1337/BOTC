import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
import sys
which = sys.argv[1] if len(sys.argv)>1 else 'all'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={'width':1000,'height':900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    info = pg.evaluate("""(which)=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; A.useScript('catfishing'); A.setCount('12');
      S.players.forEach((p,i)=>p.name=['Аня','Борис','Вика','Гоша','Даша','Егор','Женя','Зоя','Илья','Катя','Лёша','Маша'][i]);
      randomFill(true); assignSeats(); S.notesFill=true;
      const list = sheetList().filter(s => which==='all' || which.split(',').includes(s.id));
      const pa=document.getElementById('print-area'); pa.innerHTML = list.map(s=>s.html()).join('');
      pa.style.cssText='display:block;position:absolute;left:-10000px;top:0'; fitSheets(pa);
      const res=[...pa.querySelectorAll('.sheet')].map((sh,i)=>{ const foot=sh.querySelector(':scope > .sh-foot'); const kids=[...sh.children].filter(c=>c!==foot); const bottom=Math.max(...kids.map(c=>c.offsetTop+c.offsetHeight)); return i+': fs='+getComputedStyle(sh).fontSize+' bottom='+bottom+' limit='+(foot?foot.offsetTop:sh.clientHeight)+' h='+sh.scrollHeight; });
      pa.style.cssText=''; return {n:list.map(s=>s.id), res}; }""", which)
    print(info['n']); print('\n'.join(info['res']))
    pg.pdf(path='sheets3.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    b.close()
print(errs or 'ok')
