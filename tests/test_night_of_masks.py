import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':900}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    r=pg.evaluate("""()=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; A.useScript('nightofmasks');
      const out={tot:0,bad:0,ex:[],dem:{},outs:{}};
      for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<60;k++){ randomFill(true); out.tot++; const pr=setupProblems(); const d=S.selected.find(id=>teamOf(id)==='demon'); out.dem[d]=(out.dem[d]||0)+1;
        if(pr.length){out.bad++; if(out.ex.length<6) out.ex.push(n+': '+S.selected.join(',')+' :: '+pr.join(' '));} } }
      return out; }""")
    print(r)
    # play a game start + nights with each demon at 10 players
    for dem in ['nodashii','fanggu','lleech','zombuul']:
        r=pg.evaluate("""(dem)=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; A.useScript('nightofmasks'); A.setCount('10');
          let t=0; do { randomFill(true); t++; } while((!S.selected.includes(dem) || setupProblems().length) && t<300);
          assignSeats(); startGame(); S.view='night'; render();
          const steps=[...document.querySelectorAll('.step .st-title b')].map(e=>e.textContent);
          return {t, sel:S.selected.join(','), pr:setupProblems(), steps}; }""", dem)
        print(dem, r['t'], r['pr'], '\n  ', r['sel'], '\n  N1:', ' / '.join(r['steps']))
    # setup screen screenshot with plan
    pg.evaluate("()=>{ localStorage.clear(); S=newState(); A.useScript('nightofmasks'); S.view='setup'; render(); const t=document.getElementById('toast'); if(t) t.innerHTML=''; }")
    el=pg.query_selector('.scr-row.on'); el.scroll_into_view_if_needed(); 
    box=el.bounding_box(); pg.screenshot(path='nom_setup.png', clip={'x':0,'y':max(0,box['y']-20),'width':390,'height':520})
    b.close()
print(errs or 'ok')
