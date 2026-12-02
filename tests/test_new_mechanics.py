import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={'width':390,'height':844})
    pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
    pg.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    # full pool random
    r=pg.evaluate("""()=>{ localStorage.clear(); S=newState(); window.toast=()=>{}; S.pool=ROLES.filter(r=>['townsfolk','outsider','minion','demon'].includes(r.team)).map(r=>r.id); S.scriptId=null;
      let bad=0, ex=[], seen={}; for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<40;k++){ S.opt.legionK=0; randomFill(true); const pr=setupProblems(); if(pr.length){bad++; if(ex.length<6) ex.push(n+': '+pr.join(' | ')+' :: '+S.selected.join(','));} else { assignSeats(); if (S.players.filter(p=>!p.trav).some(p=>!p.role)) {bad++; ex.push('seat '+n+' '+S.selected.join(','));} for (const id of S.selected) seen[id]=1; startGame(); buildNight(); S.night=3; buildNight(); } } }
      return {bad, ex, seenCount:Object.keys(seen).length}; }""")
    print('full pool', r)
    # specific mechanics
    cases = {
      'atheist': "['atheist','washerwoman','chef','empath','monk','mayor','soldier','butler','saint','investigator']",
      'summoner': "['summoner','poisoner','washerwoman','chef','empath','monk','mayor','soldier','butler','investigator']",
      'kazali': "['kazali','washerwoman','chef','empath','monk','mayor','soldier','librarian','investigator','undertaker']",
      'typhon': "['lordoftyphon','poisoner','spy','scarletwoman','washerwoman','chef','empath','monk','mayor','soldier']",
      'xaan': "['imp','xaan','spy','washerwoman','chef','empath','monk','mayor','butler','saint']",
      'vi': "['imp','poisoner','spy','villageidiot','chef','empath','monk','mayor','soldier']",
      'boffin': "['imp','boffin','spy','washerwoman','chef','empath','monk','mayor','soldier','investigator']",
      'hermit': "['imp','baron','spy','hermit','butler','saint','recluse','chef','empath','monk']",
    }
    opts = {'xaan': "S.opt.xaanX=2;", 'vi': "S.opt.viExtra=1;", 'hermit': "S.opt.hermit=-1;"}
    for k, sel in cases.items():
        r=pg.evaluate("""([sel, opt])=>{ S=newState(); S.pool=ROLES.filter(r=>['townsfolk','outsider','minion','demon'].includes(r.team)).map(r=>r.id); A.setCount('10'); eval(opt); S.selected=eval(sel); refreshFakes(); const req=required(); const pr=setupProblems(); assignSeats(); startGame();
          const st1=buildNight().map(s=>s.key).join(','); S.night=2; const st2=buildNight().map(s=>s.key).join(','); S.night=3; const st3=buildNight().map(s=>s.key).join(','); S.night=1;
          S.view='night'; render(); const txt=[...document.querySelectorAll('.step')].map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,110)).filter(t=>/Приспешник|Демон|Ксаан|Дурач|Умник|Казали|Призыв|Владык/.test(t)).slice(0,6);
          return {need:req.need, mods:req.mods, pr, seats:S.players.map(p=>p.role+(p.align==='evil'?'(e)':'')+(p.rems.length?'['+p.rems.map(r=>r.t).join('/')+']':'')).join(' '), st1, st3, txt}; }""", [sel, opts.get(k,'')])
        print('\n==', k, r['need'], r['mods'], r['pr']); print('  ', r['seats']); print('   N1:', r['st1']); print('   N3:', r['st3'])
        for t in r['txt']: print('    ', t)
    b.close()
print('\n'.join(errs) or 'no errors')
