import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':900}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    for n in [5,6,7,8]:
      for gi in [0,1,2]:
        r=pg.evaluate("""([n,gi])=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; A.useScript('nightofmasks'); A.setCount(String(n));
          A.usePreset('nightofmasks|'+gi); const pr=setupProblems(); assignSeats(); startGame(); S.view='night'; render();
          const steps=[...document.querySelectorAll('.step')].map(e=>e.innerText.replace(/\\s+/g,' ').slice(0,70));
          const seatsOk=S.players.every(p=>p.role); const mar=S.players.find(p=>p.role==='marionette'); let adj=null;
          if(mar){ const i=S.players.indexOf(mar), L=S.players.length; adj=[S.players[(i+1)%L],S.players[(i-1+L)%L]].some(q=>teamOf(q.role)==='demon'); }
          return {sel:S.selected.join(','), pr, bluffs:S.bluffs.join(','), mf:S.marionetteFake, lf:S.lunaticFake, seatsOk, adj, steps}; }""", [n,gi])
        print(n, gi, r['pr'], '| bluffs', r['bluffs'], '| mf', r['mf'], '| lf', r['lf'], '| adj', r['adj'], r['seatsOk'])
        if n==7 and gi==2: print('   ', '\n    '.join(r['steps']))
        if n==8 and gi==1: print('   ', '\n    '.join(s for s in r['steps'] if 'Демон' in s or 'Безум' in s))
    pg.evaluate("()=>{ localStorage.clear(); S=newState(); A.useScript('nightofmasks'); A.setCount('7'); S.view='setup'; render(); const t=document.getElementById('toast'); if(t) t.innerHTML=''; }")
    el=pg.query_selector('.scr-plan'); el.screenshot(path='plan7.png')
    b.close()
print(errs or 'ok')
