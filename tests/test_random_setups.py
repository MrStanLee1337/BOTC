import pathlib
HTML = (pathlib.Path(__file__).resolve().parent.parent / 'blood-on-the-clocktower.html').as_uri()
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
    pg.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    pg.on('dialog', lambda d: (errs.append('dialog: '+d.message.replace('\n',' | ')), d.accept()))
    pg.goto(HTML)
    # Scenario A: TB 9 players with Baron
    r=pg.evaluate("""()=>{ localStorage.clear(); S=newState(); 
      A.setCount('9');
      S.selected=['imp','baron','drunk','recluse','saint','butler','washerwoman','empath','fortuneteller'];
      refreshFakes(); const pr=setupProblems(); const req=required();
      return {pr, need:req.need, mods:req.mods, drunkFake:S.drunkFake, bluffs:S.bluffs}; }""")
    print('A', r)
    r=pg.evaluate("""()=>{ assignSeats(); startGame(); S.view='night'; render();
      return [...document.querySelectorAll('.step')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,160)); }""")
    for x in r: print('  ', x)
    # Scenario random fill many times for validity
    r=pg.evaluate("""()=>{ const out={bad:0,tot:0, ex:[]}; S=newState(); S.pool=ROLES.filter(r=>['tb','bmr','snv'].includes(r.ed)).map(r=>r.id);
      for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<40;k++){ randomFill(true); out.tot++; const pr=setupProblems(); if(pr.length){out.bad++; if(out.ex.length<5) out.ex.push(n+': '+S.selected.join(',')+' :: '+pr.join(' '));} } }
      return out; }""")
    print('random', r)
    r=pg.evaluate("""()=>{ const out={bad:0,tot:0, ex:[]}; S=newState(); 
      for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<40;k++){ randomFill(true); out.tot++; const pr=setupProblems(); if(pr.length){out.bad++; if(out.ex.length<5) out.ex.push(n+': '+S.selected.join(',')+' :: '+pr.join(' '));} } }
      return out; }""")
    print('random TB', r)
    # Scenario B: mixed with No Dashii, tea lady, lunatic
    r=pg.evaluate("""()=>{ S=newState(); S.pool=ROLES.filter(r=>['tb','bmr','snv'].includes(r.ed)).map(r=>r.id); A.setCount('11');
      S.selected=['nodashii','witch','devilsadvocate','lunatic','tealady','sailor','soldier','monk','empath','flowergirl','undertaker'];
      refreshFakes(); const pr=setupProblems();
      // deterministic seating
      const order=['tealady','empath','nodashii','soldier','witch','monk','lunatic','sailor','devilsadvocate','flowergirl','undertaker'];
      S.players.forEach((p,i)=>{p.role=order[i]; p.rems=[]; applyRoleDefaults(p);}); autoReminders(); S.assigned=true;
      startGame(); S.view='night'; render();
      const txt=[...document.querySelectorAll('.step, .card')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,260));
      return {pr, txt}; }""")
    print('B problems', r['pr'])
    for x in r['txt']: print('  ', x)
    pg.screenshot(path='shots/B_night1.png', full_page=True)
    # go to day, nominate, then night 2
    r=pg.evaluate("""()=>{ A.dawn(); 
      const ps=S.players; S.today.noms.push({nominator:ps[4].id, nominee:ps[1].id, voters:[ps[2].id, ps[3].id], count:2, ghostUsed:[]});
      S.today.executed=null; render(); const d=[...document.querySelectorAll('.card')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,400));
      // add poison to monk, kill empath at day
      addRem(ps[5],'Отравлен','poison','dusk','poisoner'); kill(ps[1],'day');
      A.startNight(); render();
      const n=[...document.querySelectorAll('.step, .card')].map(s=>s.innerText.replace(/\\s+/g,' ').slice(0,300));
      return {d,n}; }""")
    for x in r['d']: print(' D ', x)
    for x in r['n']: print(' N2', x)
    pg.screenshot(path='shots/B_night2.png', full_page=True)
    # teensy
    r=pg.evaluate("""()=>{ S=newState(); A.setCount('5'); randomFill(true); assignSeats(); startGame(); S.view='night'; render(); return [...document.querySelectorAll('.step.skip')].map(s=>s.innerText.replace(/\\s+/g,' ')); }""")
    print('teensy', r)
    # sheets overflow
    r=pg.evaluate("""()=>{ S.view='sheets'; S.sheetSel={rules:1,st:1,tb:1,bmr:1,snv:1,travfab:1,custom:1,night:1}; render();
      return [...document.querySelectorAll('.sheet-prev')].map(b=>{const s=b.querySelector('.sheet'); const kids=[...s.children].filter(c=>!c.classList.contains('sh-foot')); const last=kids[kids.length-1]; const foot=s.querySelector('.sh-foot');
      const k=parseFloat(b.querySelector('.sheet-scale').style.transform.slice(6)); const sr=s.getBoundingClientRect();
      return b.dataset.sheet+' fixed='+s.classList.contains('fixed')+' scroll='+s.scrollHeight+' client='+s.clientHeight+' contentBottom='+Math.round((last.getBoundingClientRect().bottom-sr.top)/k)+' footTop='+(foot?Math.round((foot.getBoundingClientRect().top-sr.top)/k):'-')}); }""")
    for x in r: print('sheet', x)
    b.close()
print('\n'.join(errs) or 'no errors')
