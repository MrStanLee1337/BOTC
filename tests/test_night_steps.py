import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
    pg.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(HTML)
    pg.evaluate("()=>{localStorage.clear(); S=newState(); render();}")
    # random validity for every script & count
    r=pg.evaluate("""()=>{ const out={}; const toasts=[]; window.toast=(h)=>toasts.push(h);
      for (const s of SCRIPTS) { A.useScript(s.id); let bad=0, ex=[]; for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<15;k++){ S.opt.legionK=0; randomFill(true); const pr=setupProblems(); if(pr.length){bad++; if(ex.length<2) ex.push(n+': '+pr.join(' | ')+' :: '+S.selected.join(','));} else { assignSeats(); const seatsOk = regular().every(p=>p.role) && S.players.filter(p=>!p.trav).length===seatRolesOf().length; if(!seatsOk){bad++; ex.push('seat '+n);} const mar=playersWith('marionette')[0], dem=S.players.find(p=>teamOf(p.role)==='demon'); if(mar&&dem){ const nb=[nearest(dem,1,q=>!q.trav),nearest(dem,-1,q=>!q.trav)]; if(!nb.includes(mar)){bad++; ex.push('marionette not adjacent');} } } } } out[s.id]=bad+' '+ex.join(' || '); }
      return out; }""")
    for k,v in r.items(): print(k, v[:400])
    # walk a Lil Monsta + Legion game nights
    for sid, sel in [('deadlypenance', None), ('norolesbarred', ['legion','alchemist','balloonist','huntsman','damsel','pixie','noble','empath','gossip','artist']), ('whosecult', None), ('simpletown', None), ('rochambeau', None), ('reykjavik', None)]:
        res=pg.evaluate("""([sid, sel])=>{ A.useScript(sid); A.setCount('10'); if (sel) { S.selected=sel; refreshFakes(); } else randomFill(true); const pr=setupProblems(); assignSeats(); startGame(); S.view='night'; render();
           const t=[...document.querySelectorAll('.step')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,140));
           A.dawn(); render(); A.startNight(); render(); const t2=[...document.querySelectorAll('.step')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,100));
           return {sid, pr, sel:S.selected.join(','), seats:S.players.map(p=>p.role+(p.align==='evil'?'(e)':'')).join(' '), n1:t, n2:t2}; }""", [sid, sel])
        print('\n==', res['sid'], res['pr'], '\n  ', res['seats'])
        for x in res['n1']: print('   N1', x)
        print('   N2:', ' / '.join(x[:40] for x in res['n2']))
    b.close()
print('\n'.join(errs) or 'no errors')
