const fs = require('fs');
eval(fs.readFileSync(require('path').join(__dirname, '..', 'src', 'data.js'), 'utf8') + `
const ids=new Set(ROLES.map(r=>r.id)); const icons={}; for(const r of ROLES){(icons[r.icon]=icons[r.icon]||[]).push(r.id)}
console.log('roles', ROLES.length, 'dup icons', JSON.stringify(Object.entries(icons).filter(([k,v])=>v.length>1)));
console.log('no ru/ab', ROLES.filter(r=>!r.ru||!r.ab).map(r=>r.id));
console.log('night unknown', FIRST_NIGHT.concat(OTHER_NIGHT).filter(x=>!ids.has(x) && !SPECIAL_STEPS[x]));
console.log('no kinds', ROLES.filter(r=>!r.kinds.length).map(r=>r.id));
console.log('jinx bad', JINXES.filter(j=>!ids.has(j.a)||!ids.has(j.b)).length, JINXES.length);
const nr=ROLES.filter(r=>(r.fn||r.on)&&!['fabled','loric'].includes(r.team)); console.log('not in order', nr.filter(r=>(r.fn&&!FIRST_NIGHT.includes(r.id))||(r.on&&!OTHER_NIGHT.includes(r.id))).map(r=>r.id));
const c={}; for(const r of ROLES) c[r.team]=(c[r.team]||0)+1; console.log(c);
console.log('scripts missing', SCRIPTS.flatMap(s=>s.roles.concat(s.fabled||[]).filter(x=>!ids.has(x))));
`);
