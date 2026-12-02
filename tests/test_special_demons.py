import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={'width':390,'height':844})
    pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    r=pg.evaluate("""()=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; A.useScript('simpletown'); A.setCount('10');
      let t=0; do { randomFill(true); t++; } while(!(S.selected.includes('alchemist') && S.selected.includes('poppygrower')) && t<200);
      S.alchMinion='poisoner'; assignSeats(); startGame(); const before=S.players.map(p=>p.alive); A.dawn(); A.startNight();
      return {t, alive: S.players.map(p=>p.role+':'+p.alive).join(' '), log:S.log, steps: buildNight().map(s=>s.key+':'+(s.players||[]).map(p=>p.role).join('/')).join(' ')}; }""")
    print(r)
    # legion
    r=pg.evaluate("""()=>{ A.useScript('norolesbarred'); A.setCount('10'); let t=0; do { randomFill(true); t++; } while(!S.selected.includes('legion') && t<300);
      const pr=setupProblems(); assignSeats(); startGame(); S.view='night'; render();
      const st=[...document.querySelectorAll('.step')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,120));
      return {t, pr, sel:S.selected.join(','), seats:S.players.map(p=>p.role+(p.align==='evil'?'(e)':'')).join(' '), req: required(), st}; }""")
    print(r)
    b.close()
print(errs or 'no errors')
