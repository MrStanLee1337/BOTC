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
    # drunk force, TB only, all counts
    r=pg.evaluate("""()=>{ const out={}; S=newState(); S.drunkMode='force';
      for(let n=5;n<=15;n++){ A.setCount(String(n)); let ok=0,dr=0; for(let k=0;k<30;k++){ randomFill(true); if(!setupProblems().length) ok++; if(S.selected.includes('drunk')) dr++; } out[n]=ok+'/'+dr; }
      return out; }""")
    print('force TB ok/drunk per n:', r)
    r=pg.evaluate("""()=>{ let any=0; S=newState(); S.drunkMode='never'; for(let n=5;n<=15;n++){ A.setCount(String(n)); for(let k=0;k<30;k++){ randomFill(true); if(S.selected.includes('drunk')) any++; if(setupProblems().length) any+=1000; } } return any; }""")
    print('never: drunk appearances/problems', r)
    # pins
    r=pg.evaluate("""()=>{ S=newState(); A.setCount('9'); S.drunkMode='force'; let tries=0; do { randomFill(true); tries++; } while(!S.selected.includes('drunk') && tries<50);
      const ps=regular(); S.pins.drunk=ps[2].id; const dem=S.selected.find(id=>teamOf(id)==='demon'); S.pins[dem]=ps[0].id;
      const res=[]; for(let k=0;k<20;k++){ assignSeats(); res.push(ps[2].role==='drunk' && ps[0].role===dem && new Set(S.players.map(p=>p.role)).size===9); }
      return {all: res.every(Boolean), fake: ps[2].fake, sel:S.selected}; }""")
    print('pins', r)
    # setup screenshots
    pg.evaluate("""()=>{ S=newState(); S.pool=ROLES.filter(r=>['tb','bmr','snv'].includes(r.ed)).map(r=>r.id); A.setCount('10');
       S.selected=['vigormortis','mastermind','scarletwoman','drunk','mathematician','chambermaid','empath','sage','recluse','fortuneteller'];
       refreshFakes(); S.view='setup'; render(); }""")
    pg.screenshot(path='shots/s_setup.png', full_page=True)
    print('setup problems', pg.evaluate("()=>setupProblems()"))
    # night with jinxes
    r=pg.evaluate("""()=>{ S.selected=['nodashii','scarletwoman','mastermind','drunk','lunatic','mathematician','chambermaid','empath','sage','recluse']; refreshFakes(); S.opt.godfather=1;
       const pr=setupProblems(); assignSeats(); startGame(); S.view='night'; render();
       const t=[...document.querySelectorAll('.step, .card')].map(s=>s.innerText.replace(/\\s+/g,' ')).filter(x=>x.includes('Джинкс')).map(x=>x.slice(0,220));
       return {pr,t}; }""")
    print('night jinx', r)
    pg.screenshot(path='shots/s_night.png', full_page=True)
    pg.evaluate("()=>{A.roleInfo('mathematician')}")
    pg.screenshot(path='shots/s_info.png')
    pg.evaluate("()=>{closeModal(); S.view='sheets'; S.sheetSel={rules:1,st:1,tb:1,bmr:1,snv:1,travfab:1,kinds:1,custom:1,night:1}; render();}")
    r=pg.evaluate("""()=>[...document.querySelectorAll('.sheet-prev')].map(b=>{const s=b.querySelector('.sheet'); const kids=[...s.children].filter(c=>!c.classList.contains('sh-foot')); const last=kids[kids.length-1]; const foot=s.querySelector('.sh-foot');
      const k=parseFloat(b.querySelector('.sheet-scale').style.transform.slice(6)); const sr=s.getBoundingClientRect();
      return b.dataset.sheet+' fixed='+s.classList.contains('fixed')+' scroll='+s.scrollHeight+' contentBottom='+Math.round((last.getBoundingClientRect().bottom-sr.top)/k)+' footTop='+(foot?Math.round((foot.getBoundingClientRect().top-sr.top)/k):'-')})""")
    for x in r: print('sheet', x)
    pg.evaluate("""()=>{ document.getElementById('print-area').innerHTML = sheetList().map(s=>s.html()).join(''); }""")
    pg.pdf(path='sheets2.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    b.close()
print('\n'.join(errs) or 'no errors')
