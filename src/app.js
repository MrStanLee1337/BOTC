'use strict';
// ===================== УТИЛИТЫ =====================
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickRand = a => a[Math.floor(Math.random() * a.length)];
const uid = () => Math.random().toString(36).slice(2, 9);
const teamOf = id => ROLE[id] ? ROLE[id].team : null;
const sideOfRole = id => (ROLE[id] && TEAMS[ROLE[id].team]) ? TEAMS[ROLE[id].team].side : null;
const BASE_TEAMS = ['townsfolk', 'outsider', 'minion', 'demon'];
const STORE_KEY = 'botc-helper-v1';

function rname(id, withEn = true) {
  const r = ROLE[id]; if (!r) return '—';
  return esc(r.ru) + (withEn ? ` <span class="en">(${esc(r.en)})</span>` : '');
}
function rtok(id, extraCls = '') {
  const r = ROLE[id];
  if (!r) return `<span class="rt t-none ${extraCls}">?</span>`;
  return `<span class="rt t-${r.team} ${extraCls}">${r.icon}</span>`;
}
function sideLbl(side) {
  if (side === 'good') return '<span class="lbl good">добрый</span>';
  if (side === 'evil') return '<span class="lbl evil">злой</span>';
  return '';
}
function teamLbl(team) {
  const t = TEAMS[team]; if (!t) return '';
  const cls = t.side === 'good' ? 'good' : t.side === 'evil' ? 'evil' : team === 'traveller' ? 'trav' : team === 'loric' ? 'lor' : 'fab';
  return `<span class="lbl ${cls}">${t.one}</span>`;
}

function kindsHtml(id, long) {
  const r = ROLE[id]; if (!r || !r.kinds) return '';
  if (long) return r.kinds.map(k => `<div class="kind-l"><span class="kb">${KINDS[k].ic}</span> ${esc(KINDS[k].long)}</div>`).join('');
  return `<span class="kinds">${r.kinds.map(k => `<span class="kb" title="${esc(KINDS[k].long)}">${KINDS[k].ic}</span>`).join('')}</span>`;
}
function kindsLegend() {
  return `<div class="kind-legend">${KIND_ORDER.map(k => `<span><span class="kb">${KINDS[k].ic}</span> ${esc(KINDS[k].ru)}</span>`).join('')}</div>`;
}
function jinxesAmong(ids) { const s = new Set(ids); return JINXES.filter(j => s.has(j.a) && s.has(j.b)); }
function jinxesFor(id) { return JINXES.filter(j => j.a === id || j.b === id); }
const jinxPair = j => `${ROLE[j.a].icon} ${esc(ROLE[j.a].ru)} + ${ROLE[j.b].icon} ${esc(ROLE[j.b].ru)}`;
function jinxHtml(list, cls = 'note') {
  if (!list.length) return '';
  return `<div class="${cls}">🧞 <b>Сглаз${list.length > 1 ? 'ы' : ''}</b> (особое правило для пары персонажей):<ul class="tight">${list.map(j => `<li><b>${jinxPair(j)}</b>: ${esc(j.t)}</li>`).join('')}</ul></div>`;
}

// ===================== СОСТОЯНИЕ =====================
function mkPlayer(name, trav = false) {
  return { id: uid(), name, trav, role: null, fake: null, align: trav ? 'good' : null, alive: true, ghost: true, rems: [], note: '' };
}
function newState(keep) {
  return {
    v: 1,
    pool: keep ? keep.pool : ROLES.filter(r => r.ed === 'tb').map(r => r.id),
    players: keep ? keep.players.map(p => ({ ...mkPlayer(p.name, p.trav), id: p.id, role: p.trav ? p.role : null, align: p.trav ? p.align : null })) :
      Array.from({ length: 8 }, (_, i) => mkPlayer('Игрок ' + (i + 1))),
    selected: keep ? keep.selected : [], fabled: keep ? keep.fabled : [], bluffs: [],
    opt: keep ? keep.opt : { godfather: 1, sentinel: 0, balloonist: 0, huntsman: 1, legionK: 0, legionOut: 0 },
    scriptId: keep ? keep.scriptId : 'tb',
    drunkMode: keep ? keep.drunkMode : 'auto', pins: keep ? keep.pins : {}, drunkFakeLock: false,
    drunkFake: null, lunaticFake: null, lunaFake: { minions: [], bluffs: [] },
    showAb: keep ? keep.showAb : false,
    assigned: false, phase: 'setup', revealIdx: 0, revealShow: false,
    night: 0, isNight: false, day: 0, nightDone: {}, nightDeaths: [], cleared: [],
    today: { noms: [], deaths: [], executed: null }, lastDay: null, log: [],
    view: 'setup', grimPublic: false, grimLayout: 'circle', swapSel: null,
  };
}
let S;
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* хранилище недоступно */ } }
function load() {
  try { const raw = localStorage.getItem(STORE_KEY); if (raw) { const o = JSON.parse(raw); if (o && o.v === 1) return o; } } catch (e) { }
  return null;
}
const P = id => S.players.find(p => p.id === id);
const seat = p => S.players.indexOf(p) + 1;
const pname = p => p ? `${esc(p.name)} <small class="muted">#${seat(p)}</small>` : '—';
const regular = () => S.players.filter(p => !p.trav);
const inPlay = id => S.players.some(p => p.role === id);
const playersWith = id => S.players.filter(p => p.role === id);
const aliveCount = () => S.players.filter(p => p.alive).length;
const aliveRegular = () => S.players.filter(p => p.alive && !p.trav).length;
const needVotes = () => Math.ceil(aliveCount() / 2);
function log(msg) { S.log.push((S.phase === 'game' ? (S.isNight ? `Н${S.night}` : `Д${S.day}`) : 'Настр.') + ': ' + msg); }

// ===================== РАСПРЕДЕЛЕНИЕ =====================
const EXCLUSIVE = () => JINXES.filter(j => /не могут одновременно/.test(j.t));
const BOFFIN_BANNED = ['drunk', 'heretic', 'ogre', 'politician'];
function legionAuto(n) { return Math.max(Math.floor(n / 2) + 1, Math.round(n * 0.65)); }
function legionCount(n) { const k = S.opt.legionK || legionAuto(n); return Math.min(n - 1, Math.max(Math.floor(n / 2) + 1, k)); }
function outsiderMods(sel) {
  let d = 0; const notes = [];
  for (const id of sel) {
    const m = ROLE[id] && ROLE[id].mod; if (!m || m.outsiders === undefined) continue;
    if (m.outsiders === 'godfather') { d += S.opt.godfather; notes.push(`${ROLE[id].ru}: ${S.opt.godfather > 0 ? '+1' : '−1'} Изгой`); }
    else if (m.outsiders === 'balloonist') { const v = S.opt.balloonist ? 1 : 0; d += v; notes.push(`Аэронавт: ${v ? '+1 Изгой' : '+0 Изгоев'}`); }
    else if (m.outsiders === 'hermit') { const v = S.opt.hermit === -1 ? -1 : 0; d += v; notes.push(v ? 'Отшельник: −1 Изгой' : 'Отшельник: −0 Изгоев'); }
    else if (m.outsiders === 'huntsman') { const v = S.opt.huntsman === 0 ? 0 : 1; d += v; notes.push(v ? 'Егерь: Дамочка вместо Горожанина (+1 Изгой)' : 'Егерь: Дамочка уже среди Изгоев (+0)'); }
    else if (typeof m.outsiders === 'number') { d += m.outsiders; const k = Math.abs(m.outsiders); notes.push(`${ROLE[id].ru}: ${m.outsiders > 0 ? '+' : '−'}${k} ${k > 1 ? 'Изгоя' : 'Изгой'} (${m.outsiders > 0 ? 'вместо' : 'в пользу'} ${k > 1 ? k + ' Горожан' : 'Горожанина'})`); }
  }
  if (S.fabled.includes('sentinel') && S.opt.sentinel) { d += S.opt.sentinel; notes.push(`Привратник: ${S.opt.sentinel > 0 ? '+1' : '−1'} Изгой`); }
  return { d, notes };
}
function required(sel = S.selected) {
  const n = regular().length;
  if (n < 5) return { err: `Нужно минимум 5 игроков (не считая странников), сейчас ${n}.` };
  if (n > 15) return { err: `Больше 15 обычных игроков не бывает: сделайте лишних странниками (сейчас ${n}).` };
  const [t, o, m, dm] = SETUP_TABLE[n];
  const base = { townsfolk: t, outsider: o, minion: m, demon: dm };
  if (sel.includes('legion')) {
    const k = legionCount(n), good = n - k;
    const o2 = Math.min(Math.max(0, S.opt.legionOut || 0), good);
    return { n, base, need: { townsfolk: good - o2, outsider: o2, minion: 0, demon: 1 }, mods: [`Легион: ${k} из ${n} игроков — Легион, Приспешников нет, добрых ${good}`], clampNote: '', legion: k };
  }
  if (sel.includes('actortf')) {
    const good = n - m - dm;
    return { n, base, need: { townsfolk: 1, outsider: 0, minion: m, demon: dm }, mods: [`Лицедей (TF): все ${good} добрых игроков — Лицедеи, других добрых персонажей нет`], clampNote: '', actor: good };
  }
  const mods = outsiderMods(sel);
  const lil = sel.includes('lilmonsta');
  let o2 = o + mods.d; let clampNote = '';
  if (o2 < 0) { clampNote = 'Изгоев не может быть меньше 0 — лишний минус игнорируется.'; o2 = 0; }
  if (sel.includes('xaan')) { o2 = S.opt.xaanX || Math.max(1, o); mods.notes.push(`Ксаан: Изгоев ровно X = ${o2}; в ночь ${o2} все Горожане отравлены`); }
  const vi = sel.includes('villageidiot') ? (S.opt.viExtra || 0) : 0;
  if (vi) mods.notes.push(`Дурачок: +${vi} ${vi > 1 ? 'дополнительных Дурачка' : 'дополнительный Дурачок'} (вместо других Горожан; один из них пьян)`);
  if (sel.includes('atheist')) {
    mods.notes.push('Атеист: злых персонажей нет — все игроки добрые');
    return { n, base, need: { townsfolk: n - o2 - vi, outsider: o2, minion: 0, demon: 0 }, mods: mods.notes, clampNote, vi, atheist: true };
  }
  let m2 = m, dSeat = dm, mBag = m;
  if (lil) { m2 = m + 1; dSeat = 0; mBag = m2; mods.notes.push('Монстренок: Демона-игрока нет, вместо него +1 Приспешник'); }
  if (sel.includes('lordoftyphon')) { m2 = m + 1; mBag = m2; mods.notes.push('Владыка Тифона: +1 Приспешник, злые сидят подряд'); }
  let dNeed = dm;
  if (sel.includes('summoner')) { dNeed = 0; dSeat = 0; mods.notes.push('Призыватель: Демона нет до 3-й ночи (вместо него ещё 1 Горожанин)'); }
  if (sel.includes('kazali')) { mBag = 0; m2 = 0; mods.notes.push(`Казали: Приспешников при раздаче нет (вместо них ${m} Горожан); в 1-ю ночь Казали сам выбирает ${m} Приспешников`); }
  const t2 = n - o2 - mBag - dSeat - vi;
  return { n, base, need: { townsfolk: t2, outsider: o2, minion: m2, demon: dNeed }, mods: mods.notes, clampNote, lil, vi };
}
function countSel(sel = S.selected) {
  const c = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
  for (const id of sel) if (c[teamOf(id)] !== undefined) c[teamOf(id)]++;
  return c;
}
function seatRolesOf(sel = S.selected) {
  const out = [];
  for (const id of sel) {
    if (id === 'lilmonsta') continue;
    if (id === 'legion') { const k = legionCount(regular().length); for (let i = 0; i < k; i++) out.push('legion'); }
    else if (id === 'actortf') { const k = required(sel).actor || 1; for (let i = 0; i < k; i++) out.push('actortf'); }
    else if (id === 'villageidiot') { const k = 1 + (S.opt.viExtra || 0); for (let i = 0; i < k; i++) out.push('villageidiot'); }
    else out.push(id);
  }
  return out;
}
function setupProblems() {
  const req = required(); const probs = [];
  if (req.err) return [req.err];
  const c = countSel();
  for (const t of BASE_TEAMS) if (c[t] !== req.need[t]) probs.push(`${TEAMS[t].ru}: нужно ${req.need[t]}, выбрано ${c[t]}.`);
  for (const id of S.selected) { const nd = ROLE[id] && ROLE[id].needs; if (nd && !S.selected.includes(nd)) probs.push(`${ROLE[id].ru} требует, чтобы в игре был(а) ${ROLE[nd].ru}.`); }
  for (const j of EXCLUSIVE()) if (S.selected.includes(j.a) && S.selected.includes(j.b)) probs.push(`Сглаз: ${ROLE[j.a].ru} и ${ROLE[j.b].ru} не могут быть в игре вместе.`);
  if (S.selected.includes('drunk')) {
    if (!S.drunkFake) probs.push('Пьяница: выберите, каким Горожанином он себя считает.');
    else if (S.selected.includes(S.drunkFake)) probs.push('Пьяница должен считать себя Горожанином, которого НЕТ в игре.');
  }
  if (S.selected.includes('lunatic') && !S.lunaticFake) probs.push('Безумец: выберите, каким Демоном он себя считает.');
  if (S.selected.includes('marionette')) {
    if (!S.marionetteFake) probs.push('Марионетка: выберите, каким добрым персонажем она себя считает.');
    else if (S.selected.includes(S.marionetteFake)) probs.push('Марионетка должна считать себя персонажем, которого НЕТ в игре.');
  }
  if (S.selected.includes('boffin')) {
    if (!S.boffinAbility) probs.push('Умник: выберите, способность какого доброго персонажа получит Демон.');
    else if (S.selected.includes(S.boffinAbility)) probs.push('Умник: способность должна быть у персонажа, которого НЕТ в игре.');
  }
  if (S.selected.includes('alchemist')) {
    if (!S.alchMinion) probs.push('Алхимик: выберите, способность какого Приспешника он получит.');
    else if (S.selected.includes(S.alchMinion)) probs.push('Алхимик должен получить способность Приспешника, которого НЕТ в игре.');
  }
  if (S.selected.includes('actortf') && S.selected.some(id => id !== 'actortf' && ['townsfolk', 'outsider'].includes(teamOf(id)))) probs.push('Лицедей (TF): все добрые персонажи — Лицедеи, других Горожан и Изгоев в игре быть не может.');
  if (S.selected.includes('legion') && c.demon > 1) probs.push('С Легионом других Демонов быть не может.');
  for (const p of S.players) if (p.trav && !p.role) probs.push(`Странник «${p.name}»: выберите роль.`);
  return probs;
}

// ===================== СЛУЧАЙНЫЙ НАБОР =====================
function poolOf(team) { return S.pool.filter(id => teamOf(id) === team); }
// Атеист в случайный набор не попадает — его добавляют только вручную (он отменяет всё зло)
function candOf(team) { return poolOf(team).filter(id => !(id === 'drunk' && S.drunkMode === 'never') && id !== 'atheist'); }
function randomFill(fromScratch) {
  const reqTest = required(); if (reqTest.err) { toast(reqTest.err); return; }
  let keep = fromScratch ? [] : [...S.selected];
  if (S.drunkMode === 'never') keep = keep.filter(id => id !== 'drunk');
  if (S.drunkMode === 'force' && !keep.includes('drunk')) keep.push('drunk');
  let best = null, bestScore = 1e9;
  const keptGf = keep.includes('godfather'), keptBal = keep.includes('balloonist');
  for (let attempt = 0; attempt < 80; attempt++) {
    const sel = [...keep];
    const blocked = id => EXCLUSIVE().some(j => (j.a === id && sel.includes(j.b)) || (j.b === id && sel.includes(j.a)));
    const addNeeds = () => { for (const id of [...sel]) { const nd = ROLE[id] && ROLE[id].needs; if (nd && !sel.includes(nd)) sel.push(nd); } };
    const fill = (team, n) => {
      let have = sel.filter(id => teamOf(id) === team).length;
      for (const id of shuffle(candOf(team).filter(x => !sel.includes(x)))) {
        if (have >= n) break; if (blocked(id) || sel.includes(id)) continue;
        sel.push(id); have++; addNeeds();
      }
    };
    if (!keptGf) S.opt.godfather = Math.random() < .5 ? 1 : -1;
    if (!keptBal) S.opt.balloonist = Math.random() < .5 ? 1 : 0;
    if (!sel.some(id => teamOf(id) === 'demon')) fill('demon', 1);
    fill('minion', required(sel).need.minion);
    if (sel.includes('godfather') && required(sel).clampNote) S.opt.godfather = 1;
    let r, c;
    for (let it = 0; it < 8; it++) {
      addNeeds();
      fill('outsider', required(sel).need.outsider);
      fill('townsfolk', required(sel).need.townsfolk);
      r = required(sel);
      if (sel.includes('godfather') && r.clampNote) { S.opt.godfather = 1; r = required(sel); }
      // убрать лишних (сначала тех, кто не меняет подготовку)
      for (const t of BASE_TEAMS) {
        let list = sel.filter(id => teamOf(id) === t);
        while (list.length > r.need[t]) {
          const rem = list.filter(id => !keep.includes(id) && !sel.some(o => ROLE[o].needs === id));
          if (!rem.length) break;
          const plain = rem.filter(id => !ROLE[id].mod && !ROLE[id].needs);
          const x = pickRand(plain.length ? plain : rem);
          sel.splice(sel.indexOf(x), 1); list = list.filter(i => i !== x);
          r = required(sel);
        }
      }
      r = required(sel); c = countSel(sel);
      if (BASE_TEAMS.every(t => c[t] === r.need[t])) break;
    }
    r = required(sel); c = countSel(sel);
    let score = BASE_TEAMS.reduce((s, t) => s + Math.abs(c[t] - r.need[t]), 0);
    for (const id of sel) { const nd = ROLE[id].needs; if (nd && !sel.includes(nd)) score += 5; }
    if (score < bestScore) { best = sel; bestScore = score; S._bestOpt = { ...S.opt }; }
    if (score === 0) break;
  }
  S.selected = best;
  if (S._bestOpt) { S.opt = S._bestOpt; delete S._bestOpt; }
  refreshFakes();
  S.assigned = false;
  const pr = setupProblems();
  if (pr.length) toast('Не удалось собрать полностью корректный набор: ' + pr.join(' ') + (S.drunkMode === 'force' ? ' (Пьяница обязателен — нужен хотя бы 1 Изгой: при этом числе игроков их может не быть без Барона/Крестного/Фан Гу.)' : '') + ' Добавьте персонажей в набор или уберите выбранные вручную.');
}
function refreshFakes(force) {
  if (S.selected.includes('drunk')) {
    if ((force && !S.drunkFakeLock) || !S.drunkFake || S.selected.includes(S.drunkFake)) {
      const c = poolOf('townsfolk').filter(id => !S.selected.includes(id) && id !== S.marionetteFake);
      S.drunkFake = c.length ? pickRand(c) : null;
    }
  } else S.drunkFake = null;
  if (S.selected.includes('lunatic')) {
    const dem = S.selected.find(id => teamOf(id) === 'demon' && id !== 'lilmonsta' && id !== 'legion');
    if (force || !S.lunaticFake) S.lunaticFake = dem || pickRand(poolOf('demon').filter(id => id !== 'lilmonsta')) || 'imp';
  } else S.lunaticFake = null;
  if (S.selected.includes('marionette')) {
    if (force || !S.marionetteFake || S.selected.includes(S.marionetteFake)) {
      const c = poolOf('townsfolk').filter(id => !S.selected.includes(id) && id !== S.drunkFake);
      S.marionetteFake = c.length ? pickRand(c) : null;
    }
  } else S.marionetteFake = null;
  if (S.selected.includes('alchemist')) {
    if (force || !S.alchMinion || S.selected.includes(S.alchMinion)) {
      let c = poolOf('minion').filter(id => !S.selected.includes(id));
      if (!c.length) c = ROLES.filter(r => r.team === 'minion' && !S.selected.includes(r.id)).map(r => r.id);
      S.alchMinion = c.length ? pickRand(c) : null;
    }
  } else S.alchMinion = null;
  if (S.selected.includes('boffin')) {
    if (force || !S.boffinAbility || S.selected.includes(S.boffinAbility)) {
      let c = S.pool.filter(id => ['townsfolk', 'outsider'].includes(teamOf(id)) && !S.selected.includes(id) && !BOFFIN_BANNED.includes(id));
      S.boffinAbility = c.length ? pickRand(c) : null;
    }
  } else S.boffinAbility = null;
  regenBluffs(force);
}
function bluffCandidates() {
  return S.pool.filter(id => ['townsfolk', 'outsider'].includes(teamOf(id)) && !S.selected.includes(id) && id !== S.drunkFake && id !== S.marionetteFake);
}
function regenBluffs(force) {
  const cand = bluffCandidates();
  const valid = S.bluffs.filter(id => cand.includes(id));
  if (!force && valid.length === 3) { S.bluffs = valid; return; }
  // предпочитаем горожан, как в обычной практике
  const tf = shuffle(cand.filter(id => teamOf(id) === 'townsfolk'));
  const os = shuffle(cand.filter(id => teamOf(id) === 'outsider'));
  S.bluffs = [...tf, ...os].slice(0, 3);
}

// ===================== РАССАДКА =====================
function assignSeats() {
  const pr = setupProblems(); if (pr.length) { if (!confirm('Есть проблемы с набором:\n• ' + pr.join('\n• ') + '\n\nВсё равно рассадить?')) return; }
  const regs = regular();
  const seatRoles = seatRolesOf();
  if (seatRoles.length !== regs.length) { toast(`Мест под персонажей (${seatRoles.length}) не столько же, сколько игроков (${regs.length}).`); return; }
  const fixed = new Map(); // игрок → роль (закреплённые Рассказчиком)
  const pool = [...seatRoles];
  for (const [rid, pid] of Object.entries(S.pins || {})) {
    const p = P(pid); const i = pool.indexOf(rid);
    if (i < 0 || !p || p.trav || fixed.has(pid)) continue;
    fixed.set(pid, rid); pool.splice(i, 1);
  }
  const roles = shuffle(pool);
  for (const p of regs) p.role = fixed.has(p.id) ? fixed.get(p.id) : roles.shift();
  // Владыка Тифона: злые сидят подряд, он — в середине
  const lot = regs.find(p => p.role === 'lordoftyphon');
  if (lot) {
    const evilRoles = regs.filter(p => ['minion', 'demon'].includes(teamOf(p.role))).map(p => p.role);
    const others = regs.filter(p => !['minion', 'demon'].includes(teamOf(p.role))).map(p => p.role);
    const mins = shuffle(evilRoles.filter(r => r !== 'lordoftyphon'));
    const half = Math.floor(mins.length / 2);
    const line = [...mins.slice(0, half), 'lordoftyphon', ...mins.slice(half)];
    const N = regs.length, start = Math.floor(Math.random() * N);
    const seq = new Array(N).fill(null);
    line.forEach((r, i) => { seq[(start + i) % N] = r; });
    const rest = shuffle(others); for (let i = 0; i < N; i++) if (!seq[i]) seq[i] = rest.shift();
    regs.forEach((p, i) => { p.role = seq[i]; });
  }
  // Марионетка сидит рядом с Демоном
  const mar = regs.find(p => p.role === 'marionette');
  const dem = regs.find(p => teamOf(p.role) === 'demon');
  if (mar && dem) {
    const nb = [nearest(dem, 1, q => !q.trav), nearest(dem, -1, q => !q.trav)].filter(Boolean);
    if (!nb.includes(mar)) {
      const pinned = new Set(Object.values(S.pins || {}));
      const free = nb.filter(q => !pinned.has(q.id) && q !== dem);
      const tgt = pickRand(free.length ? free : nb.filter(q => q !== dem));
      if (tgt) [tgt.role, mar.role] = [mar.role, tgt.role];
    }
  }
  for (const p of S.players) { p.alive = true; p.ghost = true; p.rems = []; applyRoleDefaults(p); }
  autoReminders();
  S.assigned = true; S.swapSel = null; S.goodExecs = 0;
  log('роли рассажены');
}
function applyRoleDefaults(p) {
  if (!p.trav) p.align = sideOfRole(p.role) || 'good';
  p.fake = p.role === 'drunk' ? S.drunkFake : p.role === 'lunatic' ? S.lunaticFake : p.role === 'marionette' ? S.marionetteFake : null;
}
function addRem(p, t, eff, clear, src) { p.rems.push({ id: uid(), t, eff, clear, src }); }
function autoReminders() {
  for (const p of S.players) { p.rems = p.rems.filter(r => !r.auto); if (!p.trav) p.align = sideOfRole(p.role) || 'good'; }
  const auto = (p, t, src, eff = 'info') => { if (p) { p.rems.push({ id: uid(), t, eff, clear: 'manual', src, auto: true }); } };
  // Охотник за головами: один Горожанин злой
  if (inPlay('bountyhunter')) {
    const c = S.players.filter(p => !p.trav && teamOf(p.role) === 'townsfolk' && p.role !== 'bountyhunter');
    const x = c.length ? pickRand(c) : null;
    if (x) { x.align = 'evil'; auto(x, 'Злой горожанин', 'bountyhunter'); }
  }
  const goods = S.players.filter(p => p.align === 'good' && !p.trav);
  if (inPlay('fortuneteller') && goods.length) auto(pickRand(goods), 'Ложный Демон', 'fortuneteller');
  if (inPlay('lycanthrope')) { const c = goods.filter(p => p.role !== 'lycanthrope'); if (c.length) auto(pickRand(c), 'Ложно злой', 'lycanthrope'); }
  for (const gm of playersWith('grandmother')) { const c = goods.filter(p => p !== gm); if (c.length) auto(pickRand(c), 'Внук', 'grandmother'); }
  for (const et of playersWith('eviltwin')) { const c = goods.filter(p => p !== et); if (c.length) auto(pickRand(c), 'Близнец', 'eviltwin'); }
  if (inPlay('puzzlemaster')) { const c = S.players.filter(p => !p.trav && p.role !== 'puzzlemaster'); if (c.length) auto(pickRand(c), 'Пьян (Головоломщик)', 'puzzlemaster', 'drunk'); }
  for (const al of playersWith('alchemist')) if (S.alchMinion) auto(al, 'Способность: ' + ROLE[S.alchMinion].ru, 'alchemist');
  if (S.boffinAbility) for (const dm of S.players.filter(p => teamOf(p.role) === 'demon')) auto(dm, 'Умник: ' + ROLE[S.boffinAbility].ru, 'boffin');
  const vis = playersWith('villageidiot');
  if (vis.length > 1) auto(pickRand(vis), 'Пьян (лишний Дурачок)', 'villageidiot', 'drunk');
  const lun = playersWith('lunatic')[0];
  if (lun) {
    const m = countSel().minion || 1;
    S.lunaFake.minions = shuffle(S.players.filter(p => p !== lun && !p.trav)).slice(0, m).map(p => p.id);
    const cand = shuffle(bluffCandidates());
    S.lunaFake.bluffs = cand.slice(0, 3);
  }
}

// ===================== СОСТОЯНИЕ ИГРОКА: сбои, защита =====================
function nearest(p, dir, pred) {
  const arr = S.players, n = arr.length, i = arr.indexOf(p);
  for (let k = 1; k < n; k++) { const q = arr[((i + dir * k) % n + n) % n]; if (q !== p && pred(q)) return q; }
  return null;
}
function noDashiiPoisoned() {
  const out = [];
  for (const nd of playersWith('nodashii')) {
    if (!nd.alive) continue;
    const isTF = q => teamOf(q.role) === 'townsfolk';
    const a = nearest(nd, 1, isTF), b = nearest(nd, -1, isTF);
    for (const q of [a, b]) if (q && !out.includes(q)) out.push(q);
  }
  return out;
}
function malf(p) {
  const why = [];
  if (p.role === 'drunk') why.push('на самом деле ПЬЯНИЦА');
  for (const r of p.rems) {
    if (r.eff === 'poison') why.push('отравлен' + (r.src && ROLE[r.src] ? ` (${ROLE[r.src].ru})` : ''));
    if (r.eff === 'drunk') why.push('пьян' + (r.src && ROLE[r.src] ? ` (${ROLE[r.src].ru})` : ''));
    if (r.eff === 'lost') why.push('без способности' + (r.src && ROLE[r.src] ? ` (${ROLE[r.src].ru})` : ''));
  }
  if (teamOf(p.role) === 'townsfolk' && S.phase === 'game' && playersWith('xaan').some(x => x.alive && !isMalfBasic(x))) {
    const X = S.opt.xaanX || 1;
    if ((S.isNight && S.night === X) || (!S.isNight && S.day === X)) why.push(`отравлен (Ксаан, ночь ${X})`);
  }
  if (!p.trav && S.players.some(q => q.rems.some(r => r.eff === 'alldrunk')) && !p.rems.some(r => r.eff === 'alldrunk')) why.push('все пьяны (Менестрель)');
  if (noDashiiPoisoned().includes(p)) why.push('отравлен (сосед Но Даши)');
  return why;
}
const isMalf = p => malf(p).length > 0;
function isMalfBasic(p) { return p.rems.some(r => ['poison', 'drunk', 'lost'].includes(r.eff)); }
function teaLadySafe() {
  const out = [];
  for (const tl of playersWith('tealady')) {
    if (!tl.alive || isMalf(tl)) continue;
    const a = nearest(tl, 1, q => q.alive), b = nearest(tl, -1, q => q.alive);
    if (a && b && a.align === 'good' && b.align === 'good') { for (const q of [a, b]) if (!out.includes(q)) out.push(q); }
  }
  return out;
}
function demonProtection() {
  const L = [];
  for (const p of S.players) {
    if (!p.alive) continue;
    if (p.role === 'soldier' && !isMalf(p)) L.push(`${pname(p)} — Солдат, Демон не может его убить`);
    if (p.role === 'sailor' && !isMalf(p)) L.push(`${pname(p)} — Моряк (трезвый) не может умереть`);
    if (p.role === 'fool' && !p.rems.some(r => r.eff === 'noab')) L.push(`${pname(p)} — Шут: первая смерть не наступит${isMalf(p) ? ' (но он пьян/отравлен!)' : ''}`);
    if (p.role === 'mayor' && !isMalf(p)) L.push(`${pname(p)} — Мэр: если Демон выберет его, вместо него может умереть другой`);
    for (const r of p.rems) if (r.eff === 'safe') L.push(`${pname(p)} — «${esc(r.t)}»${r.src && ROLE[r.src] ? ' (' + ROLE[r.src].ru + ')' : ''}`);
  }
  for (const q of teaLadySafe()) L.push(`${pname(q)} — сосед Травницы, не может умереть`);
  return L;
}
function registrationNotes() {
  const L = [];
  for (const p of playersWith('spy')) L.push(`Шпион ${pname(p)} может считаться добрым, Горожанином или Изгоем`);
  for (const p of playersWith('recluse')) L.push(`Затворник ${pname(p)} может считаться злым, Приспешником или Демоном`);
  return L;
}
function roleStatusLine(p) {
  const r = ROLE[p.role];
  const fake = p.fake && ROLE[p.fake] ? ` → думает: ${ROLE[p.fake].ru}` : '';
  return (r ? r.ru : 'нет роли') + fake;
}

// ===================== ПОДСКАЗКИ ПО ГРИМУАРУ =====================
const listP = arr => arr.length ? arr.map(p => `${pname(p)} — ${esc(ROLE[p.role] ? ROLE[p.role].ru : '?')}`).join(', ') : 'нет';
const HINTS = {
  townsfolkList: () => 'Горожане в игре: ' + listP(S.players.filter(p => teamOf(p.role) === 'townsfolk')),
  outsiderList: () => 'Изгои в игре: ' + listP(S.players.filter(p => teamOf(p.role) === 'outsider')),
  minionList: () => 'Приспешники в игре: ' + listP(S.players.filter(p => teamOf(p.role) === 'minion')),
  chef: () => {
    const arr = S.players, n = arr.length; let c = 0;
    for (let i = 0; i < n; i++) if (arr[i].align === 'evil' && arr[(i + 1) % n].align === 'evil') c++;
    return `По гримуару пар злых соседей: <b>${c}</b>`;
  },
  empath: p => {
    const a = nearest(p, -1, q => q.alive), b = nearest(p, 1, q => q.alive);
    const ev = [a, b].filter((q, i, s) => q && s.indexOf(q) === i && q.align === 'evil').length;
    return `Живые соседи: ${a ? pname(a) + ' (' + (a.align === 'evil' ? 'злой' : 'добрый') + ')' : '—'}, ${b ? pname(b) + ' (' + (b.align === 'evil' ? 'злой' : 'добрый') + ')' : '—'} → по гримуару <b>${ev}</b>`;
  },
  fortuneteller: () => {
    const rh = S.players.filter(p => p.rems.some(r => r.t === 'Ложный Демон'));
    const dm = S.players.filter(p => teamOf(p.role) === 'demon');
    return `Демон: ${listP(dm)}. Ложный Демон: ${rh.length ? rh.map(pname).join(', ') : '<b>не назначен</b> (положите напоминание)'}`;
  },
  undertaker: () => {
    const ex = S.lastDay && S.lastDay.executed;
    if (!ex) return 'Вчера казни не было — Гробовщик не просыпается.';
    const p = P(ex.pid);
    return `Вчера казнён: ${pname(p)} — <b>${esc(ROLE[ex.role] ? ROLE[ex.role].ru : '?')}</b>`;
  },
  clockmaker: () => {
    const arr = S.players, n = arr.length; let best = null;
    for (const d of arr.filter(p => teamOf(p.role) === 'demon')) for (const m of arr.filter(p => teamOf(p.role) === 'minion')) {
      const k = Math.abs(arr.indexOf(d) - arr.indexOf(m)); const dist = Math.min(k, n - k); if (best === null || dist < best) best = dist;
    }
    return best === null ? 'Нет Демона или Приспешников в гримуаре.' : `По гримуару: <b>${best}</b>`;
  },
  oracle: () => `Злых среди мёртвых по гримуару: <b>${S.players.filter(p => !p.alive && p.align === 'evil').length}</b>`,
  flowergirl: () => S.lastDay ? `Сегодня Демон ${S.lastDay.demonVoted ? '<b>голосовал</b>' : '<b>не голосовал</b>'} (по записанным голосованиям)` : 'Нет данных о голосованиях за день.',
  towncrier: () => S.lastDay ? `Сегодня Приспешник ${S.lastDay.minionNominated ? '<b>номинировал</b>' : '<b>не номинировал</b>'} (по записанным номинациям)` : 'Нет данных о номинациях за день.',
  evilList: () => 'Злые по гримуару: ' + listP(S.players.filter(p => p.align === 'evil')),
  goodList: () => 'Добрые по гримуару: ' + listP(S.players.filter(p => p.align === 'good' && !p.trav)),
  demonList: () => 'Демон: ' + listP(S.players.filter(p => teamOf(p.role) === 'demon')) + '. Укажите на любых двух других.',
  shugenja: p => {
    const arr = S.players, n = arr.length, i = arr.indexOf(p);
    let cw = null, ccw = null;
    for (let k = 1; k < n; k++) { if (cw === null && arr[(i + k) % n].align === 'evil') cw = k; if (ccw === null && arr[((i - k) % n + n) % n].align === 'evil') ccw = k; }
    if (cw === null) return 'Злых нет.';
    return `Ближайший злой: по часовой — через ${cw}, против часовой — через ${ccw} → <b>${cw < ccw ? 'по часовой' : ccw < cw ? 'против часовой' : 'поровну — любое направление'}</b>`;
  },
  balloonist: () => BASE_TEAMS.map(t => `${TEAMS[t].one}: ${S.players.filter(p => teamOf(p.role) === t).map(pname).join(', ') || '—'}`).join('<br>'),
  king: () => { const dead = S.players.filter(p => !p.alive).length, alive = S.players.length - dead; return `Мёртвых ${dead}, живых ${alive} → ${dead > alive ? '<b>Король узнаёт живого персонажа</b>' : 'мёртвых не больше — Король ничего не узнаёт'}`; },
  mathematician: () => {
    const m = S.players.filter(p => isMalf(p) && p.role !== 'drunk');
    return 'Сейчас пьяны/отравлены: ' + (m.length ? m.map(pname).join(', ') : 'никто') + '. Посчитайте, у кого из них способность реально сработала неправильно (плюс иные сбои).';
  },
};

// ===================== НОЧЬ =====================
function buildNight() {
  const first = S.night === 1;
  const order = first ? FIRST_NIGHT : OTHER_NIGHT;
  const steps = [];
  const teensy = regular().length < 7 && !S.fabled.includes('toymaker');
  const poppy = playersWith('poppygrower').some(p => p.alive && !isMalf(p));
  for (const id of order) {
    if (SPECIAL_STEPS[id]) {
      if (id === 'minioninfo' || id === 'demoninfo') {
        if (!first) continue;
        let skip = teensy ? 'teensy' : poppy ? 'poppy' : '';
        if (id === 'minioninfo' && inPlay('legion')) skip = 'legion';
        if (S.selected.includes('atheist')) skip = 'atheist';
        if (id === 'demoninfo' && S.selected.includes('summoner')) skip = 'summoner';
        steps.push({ key: id, special: id, skip });
      } else steps.push({ key: id, special: id });
      continue;
    }
    const r = ROLE[id]; if (!r) continue;
    const txt = first ? r.fn : r.on; if (!txt) continue;
    if (r.team === 'fabled' || r.team === 'loric') { if (S.fabled.includes(id)) steps.push({ key: id, id, players: [], txt }); continue; }
    if ((id === 'summoner' || id === 'riot') && !first && S.night !== 3) continue;
    if (id === 'xaan' && S.night !== (S.opt.xaanX || 1)) continue;
    let ps = S.players.filter(p => (p.role === id && p.role !== 'drunk') || (p.role === 'drunk' && p.fake === id) || (p.role === 'alchemist' && S.alchMinion === id && r.team === 'minion'));
    if (id === 'lilmonsta' && S.selected.includes('lilmonsta')) ps = S.players.filter(p => teamOf(p.role) === 'minion');
    if (id === 'damsel' && first) { if (!inPlay('damsel')) continue; ps = S.players.filter(p => teamOf(p.role) === 'minion'); }
    if (ps.length) steps.push({ key: id, id, players: ps, txt });
  }
  return steps;
}
function globalNightWarnings() {
  const W = [];
  if (S.players.some(p => p.role === 'vortox' && p.alive)) W.push('<div class="bad">🌪️ <b>Вортокс в игре</b>: любая информация от способностей Горожан должна быть ЛОЖНОЙ.</div>');
  const mal = S.players.filter(p => p.alive && isMalf(p));
  if (mal.length) W.push('<div class="warn">⚠ <b>Способности не работают</b> (можно давать ложную информацию, действия без эффекта):<ul class="tight">' +
    mal.map(p => `<li>${pname(p)} — ${esc(roleStatusLine(p))}: ${malf(p).join(', ')}</li>`).join('') + '</ul></div>');
  const reg = registrationNotes();
  if (reg.length) W.push('<div class="note">🎭 ' + reg.join('<br>🎭 ') + '</div>');
  W.push(jinxHtml(jinxesAmong(S.players.map(p => p.role).filter(Boolean))));
  if (S.cleared && S.cleared.length && S.night > 1) W.push('<div class="note">🧹 На закате сняты временные напоминания: ' + S.cleared.map(esc).join(', ') + '</div>');
  return W.join('');
}
function stepWarnings(st) {
  const W = []; const r = ROLE[st.id];
  for (const p of st.players) {
    if (!p.alive && !r.wakeDead) W.push(`<div class="bad">☠ ${pname(p)} мёртв — не будите (способность утрачена)</div>`);
    if (!p.alive && r.wakeDead) W.push(`<div class="note">☠ ${pname(p)} мёртв — будите, только если он умер ЭТОЙ ночью.</div>`);
    if (p.role === 'drunk') W.push(`<div class="warn">🍺 ${pname(p)} — на самом деле <b>ПЬЯНИЦА</b>: способность не работает, информацию можно давать любую (лучше ложную, но правдоподобную).</div>`);
    const m = p.alive ? malf(p).filter(x => !x.startsWith('на самом деле')) : [];
    if (m.length) W.push(`<div class="warn">🧪 ${pname(p)}: <b>${m.join(', ')}</b> — способность не работает. ${r.info ? 'Можно солгать.' : 'Действие не имеет эффекта, но игрок не должен этого заметить.'}</div>`);
    if (p.rems.some(x => x.eff === 'noab') && ['courtier', 'professor', 'seamstress', 'assassin', 'bonecollector', 'philosopher'].includes(st.id))
      W.push(`<div class="note">${pname(p)}: способность уже использована — не будите (или будите для вида).</div>`);
  }
  if (r.info && r.team === 'townsfolk' && S.players.some(p => p.role === 'vortox' && p.alive)) W.push('<div class="bad">🌪️ Вортокс: информация ДОЛЖНА быть ложной.</div>');
  if (r.info) {
    const sp = playersWith('spy'), rc = playersWith('recluse');
    const parts = [];
    if (sp.length) parts.push(`Шпион ${sp.map(p => '#' + seat(p)).join(',')} может казаться добрым`);
    if (rc.length) parts.push(`Затворник ${rc.map(p => '#' + seat(p)).join(',')} может казаться злым`);
    if (parts.length) W.push('<div class="note">🎭 ' + parts.join('; ') + '</div>');
  }
  if (r.team === 'demon' && st.players.length) {
    const ex = S.players.find(p => p.role === 'exorcist');
    const chosen = st.players.filter(d => d.rems.some(x => x.src === 'exorcist'));
    if (ex && chosen.length) W.push(`<div class="bad">✝️ Экзорцист выбрал Демона ${chosen.map(pname).join(', ')} — Демон узнаёт Экзорциста и этой ночью <b>НЕ просыпается</b>.</div>`);
    const prot = demonProtection();
    if (prot.length && r.kills) W.push('<div class="good">🛡 <b>Защита от Демона этой ночью:</b><ul class="tight">' + prot.map(x => `<li>${x}</li>`).join('') + '</ul></div>');
    const gm = playersWith('grandmother').filter(p => p.alive);
    if (gm.length) { const gc = S.players.filter(p => p.rems.some(x => x.t === 'Внук')); if (gc.length) W.push(`<div class="note">👵 Если Демон убьёт внука (${gc.map(pname).join(', ')}) — Бабушка тоже умирает.</div>`); }
    if (playersWith('sage').some(p => p.alive)) W.push('<div class="note">🦉 Если Демон убьёт Мудреца — разбудите Мудреца и покажите 2 игроков.</div>');
    if (inPlay('lunatic')) { const t = S.players.filter(p => p.rems.some(x => x.src === 'lunatic')); W.push(`<div class="note">🤪 Сообщите Демону, кого выбрал Безумец: ${t.length ? t.map(pname).join(', ') : '(никого не отмечено)'}</div>`); }
    if (S.fabled.includes('toymaker')) W.push('<div class="note">🧸 Кукольник: Демон может отказаться от атаки (обязан хотя бы раз за игру).</div>');
    if (st.id === 'fanggu' && !st.players.some(p => p.rems.some(x => x.t === 'Прыжок был'))) W.push('<div class="note">🐉 Если цель — Изгой и прыжка ещё не было: Изгой становится злым Фан Гу, старый Фан Гу умирает.</div>');
  }
  { const inP = new Set(S.players.flatMap(p => [p.role, p.fake]).filter(Boolean)); const js = jinxesFor(st.id).filter(j => inP.has(j.a) && inP.has(j.b)); if (js.length) W.push(jinxHtml(js, 'warn')); }
  if (st.id === 'witch' && aliveRegular() <= 3) W.push('<div class="bad">🧹 Живых 3 или меньше — Ведьма теряет способность.</div>');
  if (st.id === 'zombuul' && S.lastDay && S.lastDay.deaths.length) W.push(`<div class="bad">🧟 Сегодня днём умирали (${S.lastDay.deaths.map(id => pname(P(id))).join(', ')}) — Зомбул не убивает.</div>`);
  if (st.id === 'godfather' && S.night > 1) {
    const od = S.lastDay ? S.lastDay.deaths.map(P).filter(p => p && teamOf(p.role) === 'outsider') : [];
    W.push(od.length ? `<div class="warn">🕴️ Сегодня умер Изгой (${od.map(pname).join(', ')}) — Крестный отец убивает.</div>` : '<div class="note">🕴️ Сегодня Изгои не умирали — Крестный не просыпается.</div>');
  }
  if (st.id === 'juggler' && S.night !== 2) W.push('<div class="note">🤹 Жонглер получает информацию только после своего первого дня (обычно ночь 2).</div>');
  if (st.id === 'po') W.push('<div class="note">🔥 Если прошлой ночью По никого не выбрал — сегодня он выбирает 3 игроков.</div>');
  return W.join('');
}
function stepActions(st) {
  const r = ROLE[st.id]; const A = [];
  const rems = r.rem || [];
  rems.forEach((rm, i) => A.push(`<button class="btn sm" data-a="stepRem" data-x="${st.id}|${i}">+ ${esc(rm[0])}</button>`));
  const killers = ['imp', 'zombuul', 'pukka', 'shabaloth', 'po', 'fanggu', 'vigormortis', 'nodashii', 'vortox', 'assassin', 'godfather', 'gossip', 'gambler', 'tinker', 'moonchild', 'grandmother', 'harlot', 'sweetheart'];
  if (killers.includes(st.id) || r.kills || ['farmer', 'acrobat', 'lleech'].includes(st.id)) A.push(`<button class="btn sm dark" data-a="nightKill">☠ Умирает…</button>`);
  if (['professor', 'shabaloth'].includes(st.id)) A.push(`<button class="btn sm" data-a="revivePick">↺ Оживить…</button>`);
  if (['pithag', 'snakecharmer', 'barber', 'scarletwoman', 'imp', 'fanggu', 'philosopher', 'apprentice', 'farmer', 'engineer', 'huntsman', 'damsel', 'kazali', 'summoner', 'hatter', 'cacklejack', 'riot', 'lordoftyphon'].includes(st.id)) A.push(`<button class="btn sm" data-a="changeRolePick">⇄ Сменить персонажа…</button>`);
  if (['cultleader', 'mezepheles', 'snakecharmer', 'goon', 'bountyhunter', 'ogre', 'summoner', 'kazali'].includes(st.id)) A.push(`<button class="btn sm" data-a="alignPick">☯ Сменить сторону…</button>`);
  if (['spy', 'widow'].includes(st.id)) A.push(`<button class="btn sm" data-a="view" data-x="grim">📖 Открыть гримуар</button>`);
  A.push(`<button class="btn sm" data-a="cardFor" data-x="${st.id}">🃏 Показать игроку</button>`);
  return A.join('');
}
function specialStepHtml(st) {
  const done = S.nightDone[st.key];
  let body = '', title = SPECIAL_STEPS[st.special].ru, icon = SPECIAL_STEPS[st.special].icon;
  if (st.special === 'dusk') {
    body = 'Все закрывают глаза.' + (S.night === 1 ? ' Сказочники и странники должны быть объявлены до начала ночи.' : '');
    const et = S.players.filter(p => p.trav && p.align === 'evil' && p.alive);
    if (et.length) body += `<div class="warn">🧳 Злые странники (${et.map(pname).join(', ')}) должны знать, кто Демон: ${S.players.filter(p => teamOf(p.role) === 'demon').map(pname).join(', ') || '—'}.</div>`;
  }
  const SKIPS = { teensy: 'Меньше 7 игроков: злые НЕ узнают друг друга — пропустите.', poppy: '🌺 Дурманщик жив: Приспешники и Демон НЕ узнают друг друга — пропустите (узнают, когда он умрёт).', legion: 'Легион: Приспешников нет — пропустите.', atheist: '🚫 Атеист: злых персонажей нет — пропустите.', summoner: '🕳️ Призыватель: Демона пока нет — блефы получает Призыватель (его шаг).' };
  const lil = S.selected.includes('lilmonsta');
  if (st.special === 'minioninfo') {
    if (st.skip) body = SKIPS[st.skip];
    else {
      const ex = [];
      if (lil) ex.push('Демона-игрока нет: покажите Приспешникам жетон <b>Монстренка</b>.');
      if (inPlay('marionette')) ex.push('🎎 <b>Марионетку НЕ будите</b> — она не знает, что злая.');
      if (inPlay('magician')) ex.push('🪄 Фокусника покажите Приспешникам как ещё одного Демона (экран учитывает).');
      if (inPlay('snitch')) ex.push('🐀 Болтун: покажите Приспешникам 3 персонажей не в игре (на экране).');
      const noDemon = S.selected.includes('summoner') && !S.players.some(p => teamOf(p.role) === 'demon');
      body = (noDemon ? 'Разбудите всех Приспешников: <b>Демона пока нет</b> (Призыватель создаст его в 3-ю ночь) — они узнают только друг друга.' : 'Разбудите всех Приспешников. Покажите «Это Демон» и укажите на Демона. Приспешники видят друг друга.') + (ex.length ? '<ul class="tight">' + ex.map(x => `<li>${x}</li>`).join('') + '</ul>' : '') +
        '<div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="minion">📱 Экран для Приспешников</button></div>';
    }
  }
  if (st.special === 'demoninfo') {
    if (st.skip) body = SKIPS[st.skip];
    else if (inPlay('legion')) body = 'Разбудите весь <b>Легион</b>: пусть увидят друг друга. Укажите на добрых игроков и покажите 3 блефа.' + ` <div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="demon">📱 Экран блефов</button></div>`;
    else if (lil) body = 'Демона-игрока нет (Монстренок): 3 блефа покажите Приспешникам.' + ` <div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="demon">📱 Экран блефов</button></div>`;
    else {
      const ex = [];
      if (inPlay('lunatic')) ex.push('🤪 Укажите Демону на Безумца.');
      if (inPlay('marionette')) ex.push(inPlay('magician') && playersWith('magician').some(p => p.alive) ? '🎎🧞 Сглаз с Фокусником: не уточняйте, кто Марионетка, — укажите Демону на <b>обоих</b> соседей.' : '🎎 Укажите Демону на Марионетку.');
      if (inPlay('magician')) ex.push('🪄 Фокусника покажите Демону как Приспешника (экран учитывает).');
      if (inPlay('king')) ex.push('🤴 Король: Демон узнаёт его отдельно (шаг «Король»).');
      body = 'Разбудите Демона. Покажите «Это твои Приспешники» (укажите), затем «Эти персонажи не в игре» — 3 блефа.' + (ex.length ? '<ul class="tight">' + ex.map(x => `<li>${x}</li>`).join('') + '</ul>' : '') +
        ` <div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="demon">📱 Экран для Демона</button></div>`;
    }
  }
  if (st.special === 'dawn') {
    const d = S.nightDeaths.map(P).filter(Boolean);
    body = 'Все открывают глаза. Объявите, кто умер этой ночью: ' + (d.length ? '<b>' + d.map(p => esc(p.name)).join(', ') + '</b>' : '<b>никто</b>') + '.' +
      ' <div class="step-acts"><button class="btn pri" data-a="dawn">☀ Начать день ' + S.night + '</button></div>';
  }
  return `<div class="step ${done ? 'done' : ''} ${st.skip ? 'skip' : ''}"><div class="step-h"><button class="chk" data-a="stepDone" data-x="${st.key}">${done ? '✓' : ''}</button>
    <span class="rt t-none">${icon}</span><div class="st-title"><b>${title}</b></div></div><div class="step-t">${body}</div></div>`;
}
function stepHtml(st) {
  if (st.special) return specialStepHtml(st);
  const r = ROLE[st.id]; const done = S.nightDone[st.key];
  const who = st.players.length ? st.players.map(p => `<b>${esc(p.name)}</b> #${seat(p)}${p.role === 'drunk' ? ' 🍺' : ''}${!p.alive ? ' ☠' : ''}`).join(', ') : (r.team === 'fabled' ? 'Сказочник' : r.team === 'loric' ? 'Летописец' : '');
  let hint = '';
  if (r.hint && HINTS[r.hint]) hint = st.players.length ? st.players.map(p => `<div class="hint">ℹ ${HINTS[r.hint](p)}</div>`).join('') : `<div class="hint">ℹ ${HINTS[r.hint]()}</div>`;
  const holders = t => S.players.filter(p => p.rems.some(x => x.t === t));
  if (st.id === 'eviltwin' && S.night === 1) { const h = holders('Близнец'); hint += `<div class="hint">ℹ Добрый близнец: ${h.length ? h.map(p => pname(p) + ' — ' + esc(ROLE[p.role] ? ROLE[p.role].ru : '?')).join(', ') : '<b>не назначен</b> (положите «Близнец»)'}</div>`; }
  if (st.id === 'grandmother' && S.night === 1) { const h = holders('Внук'); hint += `<div class="hint">ℹ Внук: ${h.length ? h.map(p => pname(p) + ' — ' + esc(ROLE[p.role] ? ROLE[p.role].ru : '?')).join(', ') : '<b>не назначен</b> (положите «Внук»)'}</div>`; }
  if (st.id === 'bountyhunter' && S.night === 1) { const h = holders('Злой горожанин'); hint += `<div class="hint">ℹ Злой Горожанин: ${h.length ? h.map(p => pname(p) + ' — ' + esc(ROLE[p.role].ru)).join(', ') : '<b>не назначен</b>'}</div>`; }
  if (st.id === 'alchemist' && S.night === 1) hint += `<div class="hint">ℹ Способность Алхимика: <b>${S.alchMinion ? esc(ROLE[S.alchMinion].ru) : 'не выбрана'}</b>${S.alchMinion ? ' — ' + esc(ROLE[S.alchMinion].ab) : ''}</div>`;
  if (st.id === 'lycanthrope') { const h = holders('Ложно злой'); if (h.length) hint += `<div class="hint">ℹ Для Оборотня злым считается: ${h.map(pname).join(', ')}</div>`; }
  if (st.id === 'choirboy') { const k = playersWith('king'); hint += `<div class="hint">ℹ Король: ${k.length ? k.map(p => pname(p) + (p.alive ? '' : ' ☠')).join(', ') : 'нет в игре'}. Демон: ${S.players.filter(p => teamOf(p.role) === 'demon').map(pname).join(', ') || '—'}</div>`; }
  if (st.id === 'king' && S.night === 1) hint += `<div class="hint">ℹ Демон: ${S.players.filter(p => teamOf(p.role) === 'demon').map(pname).join(', ') || '—'} — покажите ему Короля: ${playersWith('king').map(pname).join(', ')}</div>`;
  if (st.id === 'lilmonsta') { const h = holders('Нянчит'); hint += `<div class="hint">ℹ Сейчас нянчит: ${h.length ? h.map(pname).join(', ') : '<b>никто</b> (положите «Нянчит»)'}</div>`; }
  if (st.id === 'lleech' && S.night > 1) { const h = holders('Носитель'); hint += `<div class="hint">ℹ Носитель Пиявицы: ${h.length ? h.map(p => pname(p) + (p.alive ? '' : ' ☠ — Пиявица должен умереть!')).join(', ') : '<b>не отмечен</b>'}</div>`; }
  if (st.id === 'boffin' && S.night === 1) hint += `<div class="hint">ℹ Способность Демона от Умника: <b>${S.boffinAbility ? esc(ROLE[S.boffinAbility].ru) + '</b> — ' + esc(ROLE[S.boffinAbility].ab) : 'не выбрана</b>'}</div>`;
  if (st.id === 'summoner' && S.night === 1) hint += `<div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="bluffs">📱 Экран блефов</button></div>`;
  if (st.id === 'kazali' && S.night === 1) hint += `<div class="hint">ℹ Приспешников нужно: <b>${(SETUP_TABLE[regular().length] || [0, 0, 0])[2]}</b>. Выбранным игрокам смените персонажа и сторону.</div>`;
  if (st.id === 'xaan') hint += `<div class="hint">ℹ Сегодня ночь X = ${S.opt.xaanX || 1}: все Горожане отравлены до следующих сумерек (приложение уже учитывает).</div>`;
  if (st.id === 'lunatic' && S.night === 1) hint += `<div class="hint">ℹ Ложные «приспешники» Безумца: ${S.lunaFake.minions.map(id => pname(P(id))).join(', ') || '—'}; блефы: ${S.lunaFake.bluffs.map(id => esc(ROLE[id].ru)).join(', ') || '—'}</div>`;
  if (st.id === 'lunatic' && S.night === 1) hint += `<div class="step-acts"><button class="btn sm dark" data-a="screen" data-x="lunatic">📱 Экран для Безумца</button></div>`;
  return `<div class="step ${done ? 'done' : ''}" id="st-${st.key}"><div class="step-h"><button class="chk" data-a="stepDone" data-x="${st.key}">${done ? '✓' : ''}</button>
    ${rtok(st.id)}<div class="st-title"><b>${esc(r.ru)}</b> <span class="en">${esc(r.en)}</span> ${kindsHtml(st.id)}<div class="who">${who}</div></div>
    <button class="btn sm ghost" data-a="roleInfo" data-x="${st.id}">ⓘ</button></div>
    <div class="step-t">${esc(st.txt)}</div>${stepWarnings(st)}${hint}<div class="step-acts">${stepActions(st)}</div></div>`;
}

// ===================== ДЕНЬ =====================
function dayNotes() {
  const L = []; const byRole = new Map();
  for (const p of S.players) {
    for (const [id, fake] of [[p.role, false], [p.fake, true]]) {
      if (!id || !ROLE[id] || !ROLE[id].day) continue;
      if (fake && p.role !== 'drunk') continue;
      if (!byRole.has(id)) byRole.set(id, []);
      byRole.get(id).push({ p, fake });
    }
  }
  for (const [id, list] of byRole) {
    const r = ROLE[id];
    const who = list.map(({ p, fake }) => pname(p) + (fake ? ' <b style="color:var(--warn)">— на самом деле Пьяница!</b>' : '') + (!p.alive ? ' ☠' : '') + (!fake && isMalf(p) ? ' <b style="color:var(--warn)">пьян/отравлен</b>' : '')).join(', ');
    L.push(`<li>${rtok(id)} <b>${esc(r.ru)}</b> (${who}): ${esc(r.day)}</li>`);
  }
  for (const id of S.fabled) { const r = ROLE[id]; if (r && r.day) L.push(`<li>${rtok(id)} <b>${esc(r.ru)}</b>: ${esc(r.day)}</li>`); }
  const remNote = (t, label) => { const ps = S.players.filter(p => p.rems.some(x => x.t === t)); if (ps.length) L.push(`<li>📌 ${label}: ${ps.map(pname).join(', ')}</li>`); };
  for (const j of jinxesAmong(S.players.map(p => p.role).filter(Boolean))) L.push(`<li>🧞 <b>Сглаз ${jinxPair(j)}</b>: ${esc(j.t)}</li>`);
  remNote('Проклят', 'Проклят Ведьмой — умрёт, если номинирует');
  remNote('Переживёт казнь', 'Адвокат дьявола — переживёт казнь сегодня');
  remNote('Безумен', 'Безумен (Цереновус) — должен убеждать в своей «роли»');
  remNote('Хозяин', 'Хозяин Дворецкого');
  remNote('3 голоса', 'Голос ×3 (Чиновник)');
  remNote('Минус голос', 'Голос отрицательный (Вор)');
  return L;
}
function winNotes() {
  if (S.phase !== 'game') return '';
  const W = [];
  const demons = S.players.filter(p => teamOf(p.role) === 'demon' && !p.trav);
  const aliveD = demons.filter(p => p.alive);
  const ar = aliveRegular();
  if (demons.length && !aliveD.length) W.push('<div class="good">🏁 Все Демоны мертвы → <b>побеждают добрые</b>, если не сработали: Блудница (5+ живых), Кукловод, мнимая смерть Зомбула, передача Черта Приспешнику.</div>');
  if (aliveD.length && ar <= 2) W.push('<div class="bad">🏁 Живых 2 или меньше (без странников), Демон жив → <b>побеждает зло</b>.</div>');
  if (ar === 3 && playersWith('mayor').some(p => p.alive && !isMalf(p))) W.push('<div class="note">🏛️ Живы трое и Мэр жив: если сегодня не будет казни — побеждают добрые.</div>');
  if (S.selected.includes('lilmonsta') && !S.players.some(p => p.alive && teamOf(p.role) === 'minion')) W.push('<div class="good">🏁 Все Приспешники мертвы — Монстренка некому нянчить → <b>побеждают добрые</b>.</div>');
  if (playersWith('leviathan').some(p => p.alive)) {
    if ((S.goodExecs || 0) > 1) W.push(`<div class="bad">🐋 Казнено добрых: ${S.goodExecs} → <b>побеждает зло</b> (Левиафан).</div>`);
    else W.push(`<div class="note">🐋 Левиафан: казнено добрых ${S.goodExecs || 0} из 1 допустимого; сейчас день ${S.day || 0} из 5${S.day >= 5 ? ' — <b>если день закончится, побеждает зло!</b>' : ''}.</div>`);
  }
  if (S.selected.includes('atheist')) W.push('<div class="note">🚫 Атеист: злых нет. Если казнят Рассказчика — побеждает добро; если останутся двое — побеждает «зло».</div>');
  if (playersWith('riot').length && S.day >= 3) W.push('<div class="bad">🪧 Мятежник: с 3-го дня номинированные сразу умирают и тут же номинируют следующего.</div>');
  if (playersWith('heretic').some(p => !isMalf(p))) W.push('<div class="note">🔄 Еретик в игре: итог переворачивается — победители проигрывают, проигравшие побеждают.</div>');
  if (playersWith('eviltwin').some(p => p.alive)) { const tw = S.players.filter(p => p.rems.some(x => x.t === 'Близнец')); if (tw.some(p => p.alive)) W.push('<div class="note">👯 Оба близнеца живы — добрые не могут победить.</div>'); }
  return W.join('');
}
function onBlock() {
  const need = needVotes(); let best = null, bc = 0, tie = false;
  for (const n of S.today.noms) {
    if (n.count < need) continue;
    if (n.count > bc) { best = n; bc = n.count; tie = false; } else if (n.count === bc) tie = true;
  }
  return tie ? null : best;
}

// ===================== СМЕРТЬ =====================
function kill(p, how) {
  if (!p || !p.alive) return;
  const night = S.phase === 'game' && S.isNight;
  const asks = [];
  if (p.role === 'fool' && !p.rems.some(r => r.eff === 'noab') && !isMalf(p)) asks.push('Шут ещё не использовал способность — первая смерть НЕ наступает.');
  if (p.role === 'sailor' && !isMalf(p)) asks.push('Моряк (трезвый) не может умереть.');
  if (night && how !== 'exec') {
    if (p.role === 'soldier' && !isMalf(p)) asks.push('Солдата не может убить Демон.');
    if (p.rems.some(r => r.eff === 'safe')) asks.push('На игроке есть защита: ' + p.rems.filter(r => r.eff === 'safe').map(r => r.t).join(', ') + '.');
    if (teaLadySafe().includes(p)) asks.push('Игрок — сосед Травницы (оба соседа добрые) и не может умереть.');
  }
  if (how === 'exec') {
    if (p.rems.some(r => r.t === 'Переживёт казнь')) asks.push('Адвокат дьявола защитил этого игрока от смерти при казни.');
    if (inPlay('pacifist') && p.align === 'good') asks.push('Пацифист в игре: казнённый добрый игрок может не умереть (на ваше усмотрение).');
  }
  if (how === 'exec' && p.role === 'psychopath' && !isMalf(p)) asks.push('Психопат умирает при казни, только если проиграл в «камень-ножницы-бумагу» номинатору.');
  if (p.role === 'lleech' && playersWith('lleech').length && S.players.some(q => q.alive && q.rems.some(r => r.t === 'Носитель'))) asks.push('Пиявица не умирает, пока жив его носитель.');
  if (p.role === 'zombuul' && !p.rems.some(r => r.t === 'Мнимо мёртв')) asks.push('Зомбул: первая смерть мнимая — объявите мёртвым, но он продолжит действовать (можно поставить «Мнимо мёртв» вместо смерти).');
  if (asks.length && !confirm(asks.join('\n') + '\n\nВсё равно отметить игрока мёртвым?')) {
    if (p.role === 'fool') addRem(p, 'Без способности', 'noab', 'manual', 'fool');
    if (p.role === 'zombuul') addRem(p, 'Мнимо мёртв', 'info', 'manual', 'zombuul');
    render(); return;
  }
  p.alive = false; p.ghost = true;
  if (S.phase === 'game') { if (night) S.nightDeaths.push(p.id); else S.today.deaths.push(p.id); }
  log(`${p.name} умер${how === 'exec' ? ' (казнь)' : ''}`);
  deathTriggers(p, how);
  render();
}
function deathTriggers(p, how) {
  const T = []; const team = teamOf(p.role);
  if (team === 'outsider' && playersWith('godfather').some(q => q.alive)) T.push('Умер Изгой — <b>Крестный отец</b> этой ночью убьёт.');
  if (p.role === 'moonchild') T.push('<b>Дитя луны</b>: пусть публично выберет живого игрока (если добрый — умрёт ночью).');
  if (p.role === 'klutz') T.push('<b>Растяпа</b>: пусть публично выберет живого игрока; злой → добрые проигрывают.');
  if (p.role === 'sweetheart') T.push('<b>Душечка</b>: выберите игрока — он пьян до конца игры.');
  if (p.role === 'barber') T.push('<b>Парикмахер</b>: этой ночью Демон может поменять персонажей 2 игроков.');
  if (p.role === 'ravenkeeper' && S.isNight) T.push('<b>Смотритель воронов</b> умер ночью — разбудите его в свою очередь.');
  if (p.role === 'saint' && how === 'exec' && !isMalf(p)) T.push('🏁 Казнён <b>Святой</b> → добрые ПРОИГРЫВАЮТ.');
  if (how === 'exec' && team === 'minion' && playersWith('minstrel').some(q => q.alive && !isMalf(q))) T.push('Казнён Приспешник: <b>Менестрель</b> — все пьяны до заката завтра (положите «Все пьяны»).');
  if (how === 'exec' && p.rems.some(r => r.t === 'Близнец') && p.align === 'good') T.push('🏁 Казнён добрый близнец → побеждает ЗЛО.');
  if (team === 'demon') {
    const sw = playersWith('scarletwoman').filter(q => q.alive && !isMalf(q));
    if (sw.length && aliveRegular() + 1 >= 5) T.push(`<b>Блудница</b> (${sw.map(pname).join(', ')}) становится Демоном! Смените её персонажа в гримуаре.`);
    if (how === 'exec' && playersWith('mastermind').some(q => q.alive)) T.push('<b>Кукловод</b> жив: игра продолжается ещё 1 день.');
    if (p.role === 'imp' && S.isNight) T.push('Если Черт убил себя — живой Приспешник становится Чертом.');
    T.push('Проверьте победу добрых.');
  }
  if (S.isNight && S.players.some(q => q.role === 'grandmother' && q.alive) && p.rems.some(r => r.t === 'Внук')) T.push('Если внука убил Демон — <b>Бабушка</b> тоже умирает.');
  if (p.role === 'sage' && S.isNight) T.push('Если Мудреца убил Демон — разбудите его, покажите 2 игроков.');
  if (p.role === 'plaguedoctor' && !isMalf(p)) T.push('🦠 Умер <b>Чумной доктор</b>: Рассказчик получает способность Приспешника.');
  if (p.role === 'hatter' && !isMalf(p)) T.push('🧢 Умер <b>Шляпник</b>: этой ночью злые могут сменить персонажей (шаг «Шляпник»).');
  if (p.role === 'banshee' && S.isNight) T.push('👻 Если <b>Банши</b> убил Демон — утром объявите это; она голосует и номинирует дважды.');
  if (p.role === 'farmer' && S.isNight) T.push('<b>Фермер</b> умер ночью: живой добрый игрок становится Фермером (шаг «Фермер»).');
  if (p.role === 'king' && S.isNight && inPlay('choirboy')) T.push('Если Короля убил Демон — <b>Хорист</b> узнаёт Демона.');
  if (p.role === 'poppygrower') T.push('<b>Дурманщик</b> умер: этой ночью Приспешники и Демон узнают друг друга.');
  if (p.rems.some(r => r.t === 'Носитель')) T.push('Умер носитель — <b>Пиявица</b> тоже умирает!');
  if (p.rems.some(r => r.t === 'Нянчит')) T.push('Умер нянька — <b>Монстренок</b> умирает → проверьте победу добрых (и Блудницу).');
  if (p.rems.some(r => r.t === 'Безумна')) T.push('Если Пикси «безумно» убеждала, что она этот персонаж, — <b>Пикси</b> получает его способность.');
  if (how === 'exec' && p.role === 'boomdandy' && !isMalf(p)) T.push('💣 Казнён <b>Подрывник</b>: умирают все, кроме 3 игроков; через минуту все указывают — игрок с большинством умирает.');
  if (how === 'exec' && p.role === 'goblin') T.push('👺 Если Гоблин назвался при номинации — <b>побеждает зло</b>.');
  if (how === 'exec' && p.rems.some(r => r.t === 'Страх')) T.push('😱 Казнён игрок со «Страх»: если номинировал Страшила — его команда проигрывает.');
  if (how === 'exec' && p.align === 'good' && inPlay('leviathan')) T.push(`🐋 Казнён добрый игрок (всего: ${S.goodExecs || 0}). Вторая такая казнь → побеждает зло.`);
  if (T.length) toast(`☠ ${esc(p.name)}: ` + T.join('<br>'), 9000);
}
function revive(p) { if (!p) return; p.alive = true; p.ghost = true; S.nightDeaths = S.nightDeaths.filter(x => x !== p.id); S.today.deaths = S.today.deaths.filter(x => x !== p.id); log(p.name + ' ожил'); render(); }

// ===================== UI: ТОСТЫ, МОДАЛКИ, ЭКРАНЫ =====================
function toast(html, ms = 6000) {
  const box = document.createElement('div'); box.className = 'toast'; box.innerHTML = html;
  box.onclick = () => box.remove();
  $('#toast').appendChild(box); setTimeout(() => box.remove(), ms);
}
let pickCb = null, pickMulti = null;
function openModal(title, body) {
  $('#modal').innerHTML = `<div class="mbox"><div class="mhead"><h3>${title}</h3><button class="btn sm" data-a="closeModal">✕</button></div>${body}</div>`;
  $('#modal').hidden = false;
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; pickCb = null; pickMulti = null; }
function pickPlayer(title, cb, filter = () => true) {
  const ps = S.players.filter(filter);
  openModal(title, ps.length ? `<div class="pgrid">${ps.map(p => `<button class="pbtn ${p.alive ? '' : 'dead'}" data-a="pickP" data-x="${p.id}">${S.grimPublic ? '' : rtok(p.role)}<span>${esc(p.name)} <small class="muted">#${seat(p)}${p.alive ? '' : ' ☠'}</small><br><small class="muted">${S.grimPublic ? '' : esc(roleStatusLine(p))}</small></span></button>`).join('')}</div>` : '<p class="muted">Нет подходящих игроков.</p>');
  pickCb = cb;
}
function pickRole(title, cb, ids) {
  const groups = BASE_TEAMS.concat(['traveller']).map(t => {
    const list = ids.filter(id => teamOf(id) === t); if (!list.length) return '';
    return `<h3 style="font-size:13px;color:var(--muted)">${TEAMS[t].ru}</h3><div class="pgrid">${list.map(id => `<button class="pbtn" data-a="pickR" data-x="${id}">${rtok(id)}<span>${esc(ROLE[id].ru)}<br><small class="muted">${esc(ROLE[id].en)}</small></span></button>`).join('')}</div>`;
  }).join('');
  openModal(title, groups); pickCb = cb;
}
function showScreen(html) {
  $('#show').innerHTML = `<div class="show-inner">${html}<div class="show-hint">Нажмите в любом месте, чтобы закрыть</div></div>`;
  $('#show').hidden = false;
}
const showTok = id => `<div class="show-tok">${rtok(id)}<b>${esc(ROLE[id].ru)}</b><small class="muted">${esc(ROLE[id].en)}</small></div>`;
const bySeat = arr => [...arr].sort((a, b) => seat(a) - seat(b));
function screenMinion() {
  const dem = bySeat(S.players.filter(p => teamOf(p.role) === 'demon' || p.role === 'magician'));
  const min = bySeat(S.players.filter(p => teamOf(p.role) === 'minion' && p.role !== 'marionette'));
  const lil = S.selected.includes('lilmonsta');
  showScreen(`<div class="show-title">${lil ? 'Демон — Монстренок' : 'Это Демон'}</div>${lil ? `<div class="show-tokens">${showTok('lilmonsta')}</div><div class="show-sub">Выберите, кто из вас его нянчит</div>` : ''}
    <div class="show-players">${dem.map(p => `<span>${esc(p.name)}</span>`).join('') || (lil ? '' : '<span>—</span>')}</div>
    <div class="show-sub" style="margin-top:18px">Приспешники (вы все):</div><div class="show-players">${min.map(p => `<span>${esc(p.name)}</span>`).join('')}</div>
    ${inPlay('snitch') || lil ? `<div class="show-title" style="font-size:26px;margin-top:22px">Эти персонажи не в игре</div><div class="show-tokens">${S.bluffs.map(showTok).join('')}</div>` : ''}`);
}
function screenDemon(fakeFor) {
  let minions, bluffs;
  if (fakeFor) { minions = S.lunaFake.minions.map(P).filter(Boolean); bluffs = S.lunaFake.bluffs; }
  else { minions = bySeat(S.players.filter(p => teamOf(p.role) === 'minion' || p.role === 'magician')); bluffs = S.bluffs; }
  if (!fakeFor && (inPlay('legion') || S.selected.includes('lilmonsta'))) {
    const leg = inPlay('legion');
    showScreen(`${leg ? `<div class="show-title">Легион — это вы</div><div class="show-players">${playersWith('legion').map(p => `<span>${esc(p.name)}</span>`).join('')}</div>` : ''}
      <div class="show-title" style="font-size:28px;margin-top:22px">Эти персонажи не в игре</div><div class="show-tokens">${bluffs.map(showTok).join('')}</div>`);
    return;
  }
  const boff = !fakeFor && S.boffinAbility && inPlay('boffin') ? `<div class="show-sub" style="margin-top:20px">Умник дал тебе способность:</div><div class="show-tokens">${showTok(S.boffinAbility)}</div>` : '';
  showScreen(boff + `<div class="show-title">Это твои Приспешники</div><div class="show-players">${minions.map(p => `<span>${esc(p.name)}</span>`).join('') || '<span>—</span>'}</div>
    <div class="show-title" style="font-size:28px;margin-top:22px">Эти персонажи не в игре</div><div class="show-tokens">${bluffs.map(showTok).join('')}</div>`);
}
function revealCardHtml(p) {
  const shown = p.fake || p.role; const r = ROLE[shown];
  if (!r) return '<div class="rolecard"><h1>Роль не назначена</h1></div>';
  const side = p.trav ? p.align : p.fake ? sideOfRole(shown) : p.align;
  let extra = '';
  if (p.role === 'alchemist' && S.alchMinion) extra += `<div class="ab" style="margin-top:14px;border-top:1px solid #fff3;padding-top:10px"><b>Твоя способность Приспешника — ${esc(ROLE[S.alchMinion].ru)}:</b><br>${esc(ROLE[S.alchMinion].ab)}</div>`;
  if (p.role === 'boffin' && S.boffinAbility) extra += `<div class="ab" style="margin-top:14px;border-top:1px solid #fff3;padding-top:10px"><b>Демон получил способность — ${esc(ROLE[S.boffinAbility].ru)}:</b><br>${esc(ROLE[S.boffinAbility].ab)}</div>`;
  if (!p.fake && side === 'evil' && teamOf(p.role) === 'townsfolk') extra += `<div class="ab" style="margin-top:14px"><b>Ты злой Горожанин</b>: играешь за злых, но других злых не знаешь.</div>`;
  return `<div class="rolecard side-${side}">${rtok(shown)}<h1>${esc(r.ru)}</h1><div class="en">${esc(r.en)}</div>
    <div style="margin-top:8px">${teamLbl(r.team)} ${sideLbl(side)}</div><div class="ab">${esc(r.ab)}</div>${extra}</div>`;
}

// Готовые составы сценария (точно кто в игре) и план партий
const rolesRu = ids => ids.map(id => ROLE[id].ru).join(', ');
function presetLine(s, ps) {
  const by = t => ps.roles.filter(id => teamOf(id) === t);
  const jx = jinxesAmong(ps.roles);
  return `<span class="de">${rolesRu(by('demon'))}</span> · <span class="mi">${rolesRu(by('minion'))}</span>${by('outsider').length ? ` · <span class="os">${rolesRu(by('outsider'))}</span>` : ''} · ${rolesRu(by('townsfolk'))}` +
    (ps.marionetteFake ? `<br><small class="muted">Марионетка думает, что она ${ROLE[ps.marionetteFake].ru}</small>` : '') +
    (ps.bluffs ? `<br><small class="muted">Блефы Демона: ${rolesRu(ps.bluffs)}</small>` : '<br><small class="muted">Меньше 7 игроков: злые не знакомятся, блефов нет</small>') +
    (jx.length ? `<br><small style="color:#e7c06a">🧞 Сглаз: ${jx.map(jinxPair).join('; ')}</small>` : '');
}
function scriptPlanHtml(s) {
  const n = regular().length;
  let h = s.note ? `<div class="muted">${esc(s.note)}</div>` : '';
  if (s.presets && n >= 5 && n <= 8) {
    h += `<div><b>Готовые составы на ${n} игроков</b> <span class="muted">— нажмите, чтобы выбрать точно этих персонажей</span></div>`;
    h += s.presets.map((g, i) => { const ps = g.by[n]; return `<div class="pre-row"><div><b>${esc(g.name)} — «${esc(ps.name)}»</b><br>${presetLine(s, ps)}</div><button class="btn sm ${sameSet(ps.roles, S.selected) ? 'pri' : ''}" data-a="usePreset" data-x="${s.id}|${i}">${sameSet(ps.roles, S.selected) ? '✓' : 'Выбрать'}</button></div>`; }).join('');
    h += `<div class="muted">Подсказки к каждой партии и все сглазы — на листе «${esc(s.ru)}: составы на 5–8» (вкладка «Листы и правила»).</div>`;
  } else {
    if (s.presets) h += `<div class="muted">Готовые составы есть для 5–8 игроков; сейчас игроков ${n}.</div>`;
    if (s.plan) h += s.plan.map(([t, d]) => `<div><b>${esc(t)}</b> — ${esc(d)}</div>`).join('');
  }
  return `<div class="scr-plan">${h}</div>`;
}
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// ===================== ВИДЫ =====================
const VIEWS = {};
VIEWS.setup = () => {
  const req = required(); const c = countSel();
  const scrRow = s => {
    const exact = S.scriptId === s.id; const inn = s.roles.filter(id => S.pool.includes(id)).length;
    const nExp = s.roles.filter(id => ROLE[id].ed === 'exp').length;
    return `<div class="scr-row ${exact ? 'on' : ''}"><div class="scr-main"><b>${esc(s.en)}</b> <span class="muted">${esc(s.ru)}</span><br>
      <small class="muted">${s.tag ? `<span class="scr-tag">${esc(s.tag)}</span> ` : ''}${s.base ? 'базовый' : 'кастомный'}${s.author ? ' · ' + esc(s.author) : ''} · ${s.roles.length} перс.${nExp ? ` (${nExp} экспер.)` : ''}${s.fabled ? ' · + ' + s.fabled.map(id => ROLE[id].ru).join(', ') : ''}${!exact && inn ? ` · в наборе ${inn}/${s.roles.length}` : ''}</small></div>
      <button class="btn sm ${exact ? 'pri' : ''}" data-a="useScript" data-x="${s.id}">${exact ? '✓ Выбран' : 'Играть'}</button><button class="btn sm" data-a="addScript" data-x="${s.id}" title="Добавить персонажей к текущему набору">+</button></div>
      ${exact && (s.plan || s.presets) ? scriptPlanHtml(s) : ''}`;
  };
  const curScr = SCRIPTS.find(s => s.id === S.scriptId);
  const edChips = `<div class="muted" style="margin-bottom:6px">Сейчас: <b style="color:var(--text)">${curScr ? esc(curScr.en) : 'свой / смешанный набор'}</b> · ${S.pool.length} персонажей</div>
    <div class="scr-list">${SCRIPTS.filter(s => s.base).map(scrRow).join('')}</div>
    <details ${curScr && !curScr.base ? 'open' : ''} style="margin-top:8px"><summary><b>Кастомные сценарии</b> <span class="muted">(${SCRIPTS.filter(s => !s.base).length})</span></summary><div class="scr-list">${SCRIPTS.filter(s => !s.base).map(scrRow).join('')}</div></details>`;
  const poolC = BASE_TEAMS.map(t => `${poolOf(t).length} ${TEAMS[t].ru.toLowerCase()}`).join(', ');

  const nReg = regular().length;
  const quick = Array.from({ length: 11 }, (_, i) => i + 5).map(n => `<button class="chip ${n === nReg ? 'on' : ''}" data-a="setCount" data-x="${n}">${n}</button>`).join('');
  const travIds = ROLES.filter(r => r.team === 'traveller').map(r => r.id);
  const plRows = S.players.map((p, i) => `<div class="pl-row"><span class="seat">${i + 1}</span>
      <input type="text" value="${esc(p.name)}" data-c="pname" data-x="${p.id}" aria-label="Имя">
      ${p.trav ? `<span class="trav-tag">стр.</span><select data-c="travRole" data-x="${p.id}"><option value="">роль…</option>${travIds.map(id => `<option value="${id}" ${p.role === id ? 'selected' : ''}>${esc(ROLE[id].ru)}</option>`).join('')}</select>
        <button class="chip ${p.align === 'good' ? 'red on' : ''}" data-a="travAlign" data-x="${p.id}|good">доб.</button><button class="chip ${p.align === 'evil' ? 'blk on' : ''}" data-a="travAlign" data-x="${p.id}|evil">зл.</button>` : ''}
      <button class="mini" data-a="movePl" data-x="${p.id}|-1" title="Выше">↑</button><button class="mini" data-a="movePl" data-x="${p.id}|1" title="Ниже">↓</button><button class="mini" data-a="delPl" data-x="${p.id}" title="Удалить">✕</button></div>`).join('');

  let dist = '';
  if (req.err) dist = `<div class="bad">${esc(req.err)}</div>`;
  else {
    dist = `<table class="dist"><tr><th></th><th class="n">по таблице</th><th class="n">нужно</th><th class="n">выбрано</th></tr>` +
      BASE_TEAMS.map(t => `<tr><td><span class="lbl ${TEAMS[t].side}">${TEAMS[t].ru}</span></td><td class="n muted">${req.base[t]}</td><td class="n">${req.need[t]}</td><td class="n ${c[t] === req.need[t] ? 'okc' : 'badc'}">${c[t]}</td></tr>`).join('') + '</table>';
    if (req.mods.length) dist += `<div class="warn">⚖ Изменения из-за персонажей: ${req.mods.map(esc).join('; ')}</div>`;
    if (req.clampNote) dist += `<div class="warn">${esc(req.clampNote)}</div>`;
    if (S.players.some(p => p.trav)) dist += `<div class="note">Странники (${S.players.filter(p => p.trav).length}) не входят в распределение.</div>`;
  }
  const probs = setupProblems();

  const tiles = BASE_TEAMS.map(t => {
    const ids = poolOf(t); if (!ids.length) return '';
    return `<h3>${TEAMS[t].ru} <span class="muted">${c[t]}/${req.err ? '?' : req.need[t]}</span></h3><div class="tiles">${ids.map(id => {
      const r = ROLE[id]; const on = S.selected.includes(id);
      const jx = jinxesFor(id).some(j => S.pool.includes(j.a) && S.pool.includes(j.b));
      return `<button class="tile ${on ? 'on' : ''} ${id === 'drunk' && S.drunkMode === 'never' ? 'off' : ''}" data-a="toggleRole" data-x="${id}">${rtok(id)}<span class="tn">${esc(r.ru)}<small>${esc(r.en)}</small>${kindsHtml(id)}${jx ? '<small class="jx">🧞 сглаз</small>' : ''}${S.showAb ? `<span class="ab">${esc(r.ab)}</span>` : ''}</span><span class="info-i" data-a="roleInfo" data-x="${id}">ⓘ</span></button>`;
    }).join('')}</div>`;
  }).join('');

  // особые настройки
  const sp = [];
  if (S.selected.includes('godfather')) sp.push(`<div class="row"><b>Крестный отец:</b><button class="chip ${S.opt.godfather === 1 ? 'on' : ''}" data-a="gfMod" data-x="1">+1 Изгой</button><button class="chip ${S.opt.godfather === -1 ? 'on' : ''}" data-a="gfMod" data-x="-1">−1 Изгой</button></div>`);
  if (S.selected.includes('balloonist')) sp.push(`<div class="row"><b>🎈 Аэронавт:</b><button class="chip ${!S.opt.balloonist ? 'on' : ''}" data-a="optSet" data-x="balloonist|0">+0 Изгоев</button><button class="chip ${S.opt.balloonist ? 'on' : ''}" data-a="optSet" data-x="balloonist|1">+1 Изгой</button></div>`);
  if (S.selected.includes('huntsman')) sp.push(`<div class="row"><b>🌲 Егерь (+ Дамочка):</b><button class="chip ${S.opt.huntsman !== 0 ? 'on' : ''}" data-a="optSet" data-x="huntsman|1">Дамочка вместо Горожанина</button><button class="chip ${S.opt.huntsman === 0 ? 'on' : ''}" data-a="optSet" data-x="huntsman|0">Дамочка из обычных Изгоев</button></div>`);
  if (S.selected.includes('legion') && !req.err) {
    const n = req.n, k = legionCount(n), lo = Math.floor(n / 2) + 1;
    sp.push(`<div><b>🖐️ Легион:</b> <span class="muted">большинство игроков — Легион, Приспешников нет</span>
      <div class="row" style="margin-top:6px"><span>Игроков-Легиона:</span>${Array.from({ length: n - lo }, (_, i) => lo + i).map(v => `<button class="chip ${k === v ? 'on' : ''}" data-a="optSet" data-x="legionK|${v}">${v}</button>`).join('')}</div>
      <div class="row" style="margin-top:6px"><span>Из добрых — Изгоев:</span>${[0, 1, 2].filter(v => v <= n - k).map(v => `<button class="chip ${(S.opt.legionOut || 0) === v ? 'on' : ''}" data-a="optSet" data-x="legionOut|${v}">${v}</button>`).join('')}</div></div>`);
  }
  if (S.selected.includes('marionette')) {
    const opts = poolOf('townsfolk').concat(poolOf('outsider')).filter(id => !S.selected.includes(id) && id !== 'drunk');
    sp.push(`<div class="row"><b>🎎 Марионетка думает, что она:</b><select data-c="marionetteFake"><option value="">—</option>${opts.map(id => `<option value="${id}" ${S.marionetteFake === id ? 'selected' : ''}>${esc(ROLE[id].ru)}</option>`).join('')}</select><span class="muted" style="font-size:12px">сядет рядом с Демоном</span></div>`);
  }
  if (S.selected.includes('alchemist')) {
    const opts = ROLES.filter(r => r.team === 'minion' && !S.selected.includes(r.id)).map(r => r.id);
    sp.push(`<div class="row"><b>⚗️ Алхимик получает способность:</b><select data-c="alchMinion"><option value="">—</option>${opts.map(id => `<option value="${id}" ${S.alchMinion === id ? 'selected' : ''}>${esc(ROLE[id].ru)}${S.pool.includes(id) ? '' : ' (не из сценария)'}</option>`).join('')}</select></div>`);
  }
  if (S.selected.includes('villageidiot')) sp.push(`<div class="row"><b>🥴 Дурачков в игре:</b>${[0, 1, 2].map(v => `<button class="chip ${(S.opt.viExtra || 0) === v ? 'on' : ''}" data-a="optSet" data-x="viExtra|${v}">${v + 1}${v ? ' (1 из добавленных пьян)' : ''}</button>`).join('')}</div>`);
  if (S.selected.includes('hermit')) sp.push(`<div class="row"><b>🏕️ Отшельник:</b><button class="chip ${S.opt.hermit !== -1 ? 'on' : ''}" data-a="optSet" data-x="hermit|0">−0 Изгоев</button><button class="chip ${S.opt.hermit === -1 ? 'on' : ''}" data-a="optSet" data-x="hermit|-1">−1 Изгой</button></div>`);
  if (S.selected.includes('xaan')) sp.push(`<div class="row"><b>🌑 Ксаан: X =</b>${[1, 2, 3].map(v => `<button class="chip ${(S.opt.xaanX || 0) === v ? 'on' : ''}" data-a="optSet" data-x="xaanX|${v}">${v}</button>`).join('')}<span class="muted" style="font-size:12px">Изгоев = X; в ночь X Горожане отравлены</span></div>`);
  if (S.selected.includes('boffin')) {
    const opts = ROLES.filter(r => ['townsfolk', 'outsider'].includes(r.team) && !S.selected.includes(r.id) && !BOFFIN_BANNED.includes(r.id)).map(r => r.id);
    sp.push(`<div class="row"><b>🤓 Умник: Демон получает способность</b><select data-c="boffinAbility"><option value="">—</option>${opts.map(id => `<option value="${id}" ${S.boffinAbility === id ? 'selected' : ''}>${esc(ROLE[id].ru)}${S.pool.includes(id) ? '' : ' (не из сценария)'}</option>`).join('')}</select></div>`);
  }
  if (S.selected.includes('atheist')) sp.push('<div class="note">🚫 <b>Атеист</b>: злых персонажей нет. Вы можете нарушать правила; если игроки казнят Рассказчика — побеждает добро.</div>');
  if (S.selected.includes('kazali')) sp.push('<div class="note">🦇 <b>Казали</b>: при раздаче Приспешников нет — в 1-ю ночь Казали выберет, кто станет Приспешниками (шаг «Казали» → «Сменить персонажа»).</div>');
  if (S.selected.includes('summoner')) sp.push('<div class="note">🕳️ <b>Призыватель</b>: Демона нет до 3-й ночи; Призыватель получает 3 блефа и в 3-ю ночь создаёт Демона.</div>');
  if (S.selected.includes('lordoftyphon')) sp.push('<div class="note">🌋 <b>Владыка Тифона</b>: +1 Приспешник; при рассадке злые сядут подряд, Владыка — в середине.</div>');
  if (S.selected.includes('lilmonsta')) sp.push('<div class="note">👶 <b>Монстренок</b>: Демона-игрока нет, вместо него +1 Приспешник. Каждую ночь Приспешники решают, кто нянчит жетон — тот и считается Демоном.</div>');
  if (S.selected.includes('bountyhunter')) sp.push('<div class="note">🎯 <b>Охотник за головами</b>: при раздаче один Горожанин станет злым (видно в рассадке, можно сменить).</div>');
  if (S.fabled.includes('sentinel')) sp.push(`<div class="row"><b>Привратник:</b>${[-1, 0, 1].map(v => `<button class="chip ${S.opt.sentinel === v ? 'on' : ''}" data-a="sentMod" data-x="${v}">${v > 0 ? '+1' : v < 0 ? '−1' : '0'}</button>`).join('')}</div>`);
  {
    const dm = S.drunkMode;
    let h = `<div><b>🍺 Пьяница</b> <span class="muted">— Изгой, который думает, что он Горожанин</span>
      <div class="row" style="margin-top:6px"><span class="muted">В случайном наборе:</span>
      <button class="chip ${dm === 'auto' ? 'on' : ''}" data-a="drunkMode" data-x="auto">как выпадет</button>
      <button class="chip ${dm === 'force' ? 'on' : ''}" data-a="drunkMode" data-x="force">обязательно</button>
      <button class="chip ${dm === 'never' ? 'on' : ''}" data-a="drunkMode" data-x="never">исключить</button></div>`;
    if (!S.pool.includes('drunk') && dm !== 'never') h += `<div class="muted" style="font-size:13px;margin-top:4px">Пьяницы нет в наборе персонажей (он из Trouble Brewing), но «обязательно» всё равно добавит его.</div>`;
    if (S.selected.includes('drunk')) {
      const opts = poolOf('townsfolk').filter(id => !S.selected.includes(id));
      const regs = regular();
      h += `<div class="row" style="margin-top:6px"><span>Кто Пьяница:</span><select data-c="drunkWho"><option value="">🎲 случайный игрок</option>${regs.map(p => `<option value="${p.id}" ${S.pins.drunk === p.id ? 'selected' : ''}>${esc(p.name)} (#${seat(p)})</option>`).join('')}</select></div>
        <div class="row" style="margin-top:6px"><span>Думает, что он:</span><select data-c="drunkFake"><option value="">—</option>${opts.map(id => `<option value="${id}" ${S.drunkFake === id ? 'selected' : ''}>${esc(ROLE[id].ru)}</option>`).join('')}</select>
        <button class="btn sm" data-a="drunkFakeRand">🎲 случайно</button>${S.drunkFakeLock ? '<span class="muted" style="font-size:12px">выбран Рассказчиком</span>' : '<span class="muted" style="font-size:12px">выбран случайно</span>'}</div>`;
    } else h += `<div class="muted" style="font-size:13px;margin-top:4px">Сейчас Пьяницы нет среди персонажей в игре. Отметьте его в п. 4, чтобы выбрать игрока и роль вручную.</div>`;
    sp.push(h + '</div>');
  }
  if (S.selected.includes('lunatic')) {
    sp.push(`<div class="row"><b>🤪 Безумец думает, что он:</b><select data-c="lunaticFake"><option value="">—</option>${ROLES.filter(r => r.team === 'demon').map(r => `<option value="${r.id}" ${S.lunaticFake === r.id ? 'selected' : ''}>${esc(r.ru)}</option>`).join('')}</select></div>`);
  }
  const bcand = bluffCandidates();
  sp.push(`<div><b>Блефы Демона</b> <span class="muted">(3 добрых персонажа не в игре)</span><div class="row" style="margin-top:6px">${[0, 1, 2].map(i => `<select data-c="bluff" data-x="${i}"><option value="">—</option>${bcand.concat(S.bluffs[i] && !bcand.includes(S.bluffs[i]) ? [S.bluffs[i]] : []).map(id => `<option value="${id}" ${S.bluffs[i] === id ? 'selected' : ''}>${esc(ROLE[id].ru)}</option>`).join('')}</select>`).join('')}<button class="btn sm" data-a="regenBluffs">🎲</button></div></div>`);
  const fab = ROLES.filter(r => r.team === 'fabled'), lor = ROLES.filter(r => r.team === 'loric');
  const fabTile = r => `<button class="tile ${S.fabled.includes(r.id) ? 'on' : ''}" data-a="toggleFab" data-x="${r.id}">${rtok(r.id)}<span class="tn">${esc(r.ru)}<small>${esc(r.en)}</small><span class="ab">${esc(r.ab)}</span></span></button>`;
  const jSel = jinxesAmong(S.selected), jPool = jinxesAmong(S.pool);
  if (jPool.length) sp.push(`<div><b>🧞 Сглазы</b> <span class="muted">— официальные поправки для пар персонажей, которые плохо сочетаются</span>
    ${jinxHtml(jSel, 'warn')}${jPool.length > jSel.length ? `<div class="muted" style="font-size:13px">В наборе есть ещё пары со сглазами, но обе роли сейчас не в игре: ${jPool.filter(j => !jSel.includes(j)).map(jinxPair).join('; ')}.</div>` : ''}
    ${!S.fabled.includes('djinn') ? `<div class="row" style="margin-top:6px"><span class="muted" style="font-size:13px">По правилам, если в сценарии есть сглазы, в игру добавляется Сказочник «Джинн», и все знают эти правила.</span><button class="btn sm" data-a="toggleFab" data-x="djinn">+ Джинн</button></div>` : ''}</div>`);
  sp.push(`<div><b>Сказочники</b> <span class="muted">(необязательно; открытые правила Рассказчика, их объявляют всем перед игрой)</span><div class="tiles fab-tiles" style="margin-top:6px">${fab.map(fabTile).join('')}</div></div>`);
  sp.push(`<details><summary><b>Летописцы</b> <span class="muted">(экспериментальные правила, меняющие формат партии)</span></summary><div class="tiles fab-tiles" style="margin-top:6px">${lor.map(fabTile).join('')}</div></details>`);

  // закрепления
  const pinList = Object.entries(S.pins).filter(([rid, pid]) => rid && pid);
  let pins = `<div style="margin:10px 0"><b>📌 Закрепить роль за игроком</b> <span class="muted" style="font-size:13px">— остальные роли раздаются случайно</span>
    <div class="row" style="margin-top:6px"><select id="pinRole"><option value="">роль…</option>${S.selected.map(id => `<option value="${id}">${esc(ROLE[id].ru)}</option>`).join('')}</select>
    <select id="pinPl"><option value="">игрок…</option>${regular().map(p => `<option value="${p.id}">${esc(p.name)} (#${seat(p)})</option>`).join('')}</select><button class="btn sm" data-a="pinAdd">Закрепить</button></div>`;
  if (pinList.length) pins += `<div class="chips" style="margin-top:6px">${pinList.map(([rid, pid]) => `<button class="chip on" data-a="pinDel" data-x="${rid}">${ROLE[rid] ? ROLE[rid].icon + ' ' + esc(ROLE[rid].ru) : rid} → ${esc(P(pid) ? P(pid).name : '?')}${S.selected.includes(rid) ? '' : ' (роль не в игре)'} ✕</button>`).join('')}</div>`;
  pins += '</div>';
  // рассадка
  let seats = '';
  if (S.assigned) {
    seats = `<p class="muted">Нажмите на двух игроков, чтобы поменять их персонажей местами.</p>` + S.players.map(p => `<div class="assign-row ${S.swapSel === p.id ? 'sel' : ''}" data-a="swapPick" data-x="${p.id}">
      <span class="muted" style="width:22px;text-align:right">${seat(p)}</span>${rtok(p.role)}<div class="who"><b>${esc(p.name)}</b><small>${esc(roleStatusLine(p))} ${p.trav ? '· странник, ' + (p.align === 'evil' ? 'злой' : 'добрый') : ''}</small></div></div>`).join('');
    const auto = [];
    for (const p of S.players) for (const r of p.rems.filter(x => x.auto)) auto.push(`${esc(r.t)} (${ROLE[r.src] ? ROLE[r.src].ru : ''}): <b>${esc(p.name)}</b> <button class="btn sm" data-a="reAuto" data-x="${p.id}|${r.id}">сменить</button>`);
    if (S.lunaFake.minions.length && inPlay('lunatic')) auto.push(`Ложные «приспешники» Безумца: <b>${S.lunaFake.minions.map(id => esc(P(id) ? P(id).name : '?')).join(', ')}</b> <button class="btn sm" data-a="reLunaMin">сменить</button>`);
    if (auto.length) seats += `<div class="note" style="margin-top:8px">Автоматически назначено (можно сменить):<br>${auto.join('<br>')}</div>`;
  }
  return `
  <section class="card"><h2>1. Набор персонажей</h2>
    <div class="chips">${edChips}</div>
    <p class="muted" style="margin:8px 0">В наборе: ${poolC}. «Играть» — взять сценарий целиком, «+» — добавить его персонажей к текущему набору.</p>
    <div class="row"><button class="btn" data-a="editPool">✎ Выбрать персонажей вручную</button></div>
    ${jinxesAmong(S.pool).length ? `<p class="muted" style="margin:8px 0 0;font-size:13px">🧞 В наборе ${jinxesAmong(S.pool).length} пар(ы) с сглазами — подробности в п. 5.</p>` : ''}</section>
  <section class="card"><h2>2. Игроки <span class="muted" style="font-size:13px;font-weight:400">— в порядке рассадки по часовой стрелке</span></h2>
    <div class="chips" style="margin-bottom:8px">${quick}</div>${plRows}
    <div class="row" style="margin-top:8px"><button class="btn" data-a="addPl">+ Игрок</button><button class="btn" data-a="addTrav">+ Странник</button><button class="btn ghost" data-a="travHelp">Кто такие странники?</button></div></section>
  <section class="card"><h2>3. Распределение</h2>${dist}</section>
  <section class="card"><h2>4. Персонажи в игре</h2>
    <div class="row" style="margin-bottom:6px"><button class="btn pri" data-a="randFill">🎲 Дополнить случайно</button><button class="btn" data-a="randNew">🔄 Новый случайный набор</button><button class="btn ghost" data-a="clearSel">✖ Очистить</button>
    <label class="row" style="gap:4px;font-size:13px"><input type="checkbox" data-c="showAb" ${S.showAb ? 'checked' : ''}> способности</label></div>
    <p class="muted" style="margin:4px 0 8px">Отметьте нужных персонажей сами или нажмите «Дополнить» — выбранные останутся, остальное заполнится по правилам (с учётом Барона и др.).</p>
    ${probs.length ? `<div class="bad">${probs.map(esc).join('<br>')}</div>` : (S.selected.length ? '<div class="good">✓ Набор соответствует правилам.</div>' : '')}
    ${kindsLegend()}${tiles}</section>
  <section class="card"><h2>5. Особые настройки</h2>${sp.join('<div style="height:10px"></div>')}</section>
  <section class="card"><h2>6. Рассадка и раздача</h2>${pins}
    <div class="row"><button class="btn pri" data-a="assign">🔀 ${S.assigned ? 'Перераздать' : 'Раздать'} роли по местам</button>
    ${S.assigned ? '<button class="btn pri" data-a="startReveal">📱 Показать роли игрокам</button><button class="btn" data-a="startNoReveal">⏭ Сразу к первой ночи</button>' : ''}</div>
    ${seats}</section>
  <section class="card"><h2>Сброс</h2><div class="row"><button class="btn" data-a="resetGame">↺ Новая игра (оставить игроков и набор)</button><button class="btn ghost" data-a="resetAll">Сбросить всё</button></div></section>`;
};

VIEWS.reveal = () => {
  if (!S.assigned) return `<div class="card"><p>Сначала раздайте роли во вкладке «Игра».</p></div>`;
  const ps = S.players; const i = S.revealIdx;
  if (i >= ps.length) return `<div class="reveal"><div style="font-size:60px">✅</div><div class="pass-name">Все роли розданы</div>
    <p class="muted">Верните телефон Рассказчику.</p><button class="btn pri big-btn" data-a="toNight">🌙 Начать первую ночь</button>
    <button class="btn ghost" data-a="revealRestart">Начать раздачу заново</button></div>`;
  const p = ps[i];
  if (!S.revealShow) return `<div class="reveal"><div class="progress">Игрок ${i + 1} из ${ps.length}</div>
    <div class="muted">Передайте телефон игроку</div><div class="pass-name">${esc(p.name)}</div><div class="muted">место №${i + 1}${p.trav ? ' · странник' : ''}</div>
    <button class="btn pri big-btn" data-a="revealShow">👁 Я — ${esc(p.name)}, показать роль</button>
    <div class="row"><button class="btn ghost sm" data-a="revealPrev">← назад</button><button class="btn ghost sm" data-a="revealSkip">пропустить →</button></div>
    <button class="btn ghost sm" data-a="revealExit" style="margin-top:30px;opacity:.6">выйти из раздачи (Рассказчик)</button></div>`;
  return `<div class="reveal"><div class="progress">${esc(p.name)} — запомните роль</div>${revealCardHtml(p)}
    <button class="btn dark big-btn" data-a="revealNext">🙈 Запомнил(а), скрыть</button></div>`;
};

function grimCircle(pub) {
  const ps = S.players; const n = ps.length || 1;
  const t = n <= 6 ? 64 : n <= 9 ? 54 : n <= 12 ? 46 : n <= 16 ? 40 : 34;
  const w = t + 30;
  const Rx = 40, Ry = n > 8 ? 43 : 41;
  const toks = ps.map((p, i) => {
    const ang = -Math.PI / 2 + 2 * Math.PI * i / n;
    const x = 50 + Rx * Math.cos(ang), y = 50 + Ry * Math.sin(ang);
    const roleId = pub ? null : p.role;
    const badges = pub ? '' : p.rems.map(r => `<span class="gb ${r.eff}">${esc(r.t)}</span>`).join('');
    return `<div class="gtok ${p.alive ? '' : 'dead'}" style="left:${x}%;top:${y}%;--t:${t}px;--w:${w}px" data-a="${pub ? 'pubTap' : 'player'}" data-x="${p.id}">
      <span class="seatno">${i + 1}</span>${pub ? `<span class="rt t-none">${p.trav ? '🧳' : ''}</span>` : rtok(roleId)}${p.alive ? '' : '<span class="shroud">☠</span>'}
      ${pub ? '' : `<div class="grole">${esc(ROLE[p.role] ? ROLE[p.role].ru : '—')}</div>${p.fake ? `<div class="gthinks">≈${esc(ROLE[p.fake].ru)}</div>` : ''}`}
      <div class="gname">${esc(p.name)}</div>${p.alive ? '' : `<span class="ghost ${p.ghost ? '' : 'used'}">голос</span>`}
      <div class="gbadges">${badges}</div></div>`;
  }).join('');
  let center = `<div class="gc-title">${S.phase === 'game' ? (S.isNight ? '🌙 Ночь ' + S.night : '☀ День ' + S.day) : 'Подготовка'}</div>
    <div>Живых: <b>${aliveCount()}</b> из ${ps.length}<br>Для казни: <b>${needVotes()}</b></div>`;
  if (!pub && S.bluffs.length) center += `<div style="margin-top:6px">Блефы: ${S.bluffs.map(id => rtok(id)).join(' ')}</div>`;
  if (S.fabled.length) center += `<div style="margin-top:6px">${S.fabled.map(id => rtok(id)).join(' ')}</div>`;
  return `<div class="grim-wrap ${n > 8 ? 'tall' : ''} ${n > 12 ? 'many' : ''}">${toks}<div class="grim-center">${center}</div></div>`;
}
function grimList(pub) {
  return `<div class="glist">${S.players.map((p, i) => `<div class="gl ${p.alive ? '' : 'dead'}" data-a="${pub ? 'pubTap' : 'player'}" data-x="${p.id}">
    ${pub ? `<span class="rt t-none">${i + 1}</span>` : rtok(p.role)}<div class="gmain"><b>${i + 1}. ${esc(p.name)}</b> ${p.alive ? '' : '☠ ' + (p.ghost ? '<small>(голос есть)</small>' : '<small>(голос потрачен)</small>')}
    ${pub ? '' : `<br><small>${esc(roleStatusLine(p))} · ${p.align === 'evil' ? 'злой' : 'добрый'}${p.trav ? ' · странник' : ''}</small>
    ${p.rems.length ? '<div class="gbadges" style="justify-content:flex-start">' + p.rems.map(r => `<span class="gb ${r.eff}">${esc(r.t)}</span>`).join('') + '</div>' : ''}
    ${malf(p).length ? `<small style="color:var(--warn)">⚠ ${malf(p).join(', ')}</small>` : ''}`}</div></div>`).join('')}</div>`;
}
VIEWS.grim = () => {
  if (!S.players.some(p => p.role)) return `<div class="card"><p>Гримуар появится после раздачи ролей (вкладка «Игра»).</p></div>`;
  const pub = S.grimPublic;
  return `<div class="row" style="justify-content:space-between;margin-bottom:10px">
      <div class="row"><button class="btn ${pub ? '' : 'pri'}" data-a="grimPub" data-x="0">👁 Гримуар</button><button class="btn ${pub ? 'pri' : ''}" data-a="grimPub" data-x="1">🙈 Скрыть (площадь)</button></div>
      <div class="row"><button class="chip ${S.grimLayout === 'circle' ? 'on' : ''}" data-a="grimLayout" data-x="circle">Круг</button><button class="chip ${S.grimLayout === 'list' ? 'on' : ''}" data-a="grimLayout" data-x="list">Список</button></div></div>
    ${pub ? '<div class="note">Режим «площадь»: роли скрыты — экран можно показывать игрокам (кто жив, у кого остался голос).</div>' : winNotes()}
    <div class="${pub ? 'public' : ''}">${S.grimLayout === 'circle' ? grimCircle(pub) : grimList(pub)}</div>
    ${pub ? '' : '<p class="muted" style="text-align:center">Нажмите на игрока: смерть, напоминания, смена персонажа, показать роль.<br>≈ — кем себя считает игрок (Пьяница, Безумец).</p>'}`;
};

VIEWS.night = () => {
  if (S.phase !== 'game') return `<div class="card"><p>Ночь начнётся после раздачи ролей.</p></div>`;
  if (!S.isNight) return `<div class="card"><h2>Сейчас день ${S.day}</h2><p>Порядок ночи появится, когда вы начнёте следующую ночь (вкладка «День» → «Начать ночь»).</p>
    <button class="btn" data-a="peekNight">${S.peek ? 'Скрыть' : 'Посмотреть'} порядок следующей ночи</button></div>${S.peek ? peekNight() : ''}`;
  return nightBody(false);
};
function peekNight() { S.night++; let h = ''; try { h = nightBody(true); } finally { S.night--; } return h; }
function nightBody(preview) {
  const steps = buildNight();
  const total = steps.length, done = steps.filter(s => S.nightDone[s.key]).length;
  return `<div class="card"><h2>${preview ? 'Предпросмотр: ' : ''}${S.night === 1 ? 'Первая ночь' : 'Ночь ' + S.night} <span class="muted" style="font-size:13px;font-weight:400">${done}/${total}</span></h2>
    ${globalNightWarnings()}${winNotes()}</div>${steps.map(stepHtml).join('')}`;
}

VIEWS.day = () => {
  if (S.phase !== 'game') return `<div class="card"><p>День начнётся после первой ночи.</p></div>`;
  if (S.isNight) return `<div class="card"><h2>Сейчас ночь ${S.night}</h2><p>Завершите ночь кнопкой «Начать день» в конце списка ночи.</p><button class="btn pri" data-a="dawn">☀ Начать день ${S.night}</button></div>`;
  const nd = (S.lastNightDeaths || []).map(P).filter(Boolean);
  const blk = onBlock();
  const noms = S.today.noms.map((n, i) => {
    const a = P(n.nominator), b = P(n.nominee);
    return `<div class="nom ${blk === n ? 'block' : ''}"><span class="cnt">${n.count}</span><div style="flex:1"><b>${esc(b ? b.name : '?')}</b> <small class="muted">— номинатор: ${esc(a ? a.name : '?')}</small>
      <br><small class="muted">За: ${n.voters.map(id => esc(P(id) ? P(id).name : '?')).join(', ') || 'никто'}</small>${blk === n ? '<br><b style="color:var(--red-l)">⚖ на плахе</b>' : ''}</div>
      <button class="btn sm ghost" data-a="delNom" data-x="${i}">✕</button></div>`;
  }).join('');
  const notes = dayNotes();
  return `<div class="card"><h2>☀ День ${S.day}</h2>
    <div class="row"><div class="stat"><b>${aliveCount()}</b><span>живых</span></div><div class="stat"><b>${needVotes()}</b><span>голосов для казни</span></div>
    <div class="stat"><b>${S.players.filter(p => !p.alive && p.ghost).length}</b><span>голосов мёртвых</span></div></div>
    <p>Этой ночью умерли: <b>${nd.length ? nd.map(p => esc(p.name)).join(', ') : 'никто'}</b></p>${winNotes()}</div>
  ${notes.length ? `<div class="card"><h2>Не забыть сегодня</h2><ul class="tight">${notes.join('')}</ul></div>` : ''}
  <div class="card"><h2>Номинации</h2>${noms || '<p class="muted">Номинаций пока не было.</p>'}
    <div class="row" style="margin-top:8px"><button class="btn pri" data-a="newNom">+ Номинация</button>
    ${blk ? `<button class="btn dark" data-a="execBlock">⚖ Казнить: ${esc(P(blk.nominee).name)}</button>` : ''}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-a="execAny">Казнь без голосования…</button><button class="btn sm" data-a="dayKill">☠ Смерть днём (не казнь)…</button></div>
    ${S.today.executed ? `<div class="note">Сегодня казнён: <b>${esc(P(S.today.executed).name)}</b></div>` : ''}</div>
  <div class="card"><button class="btn pri" data-a="startNight" style="width:100%;padding:14px">🌙 Завершить день → ночь ${S.night + 1}</button></div>
  <div class="card"><h2>Журнал</h2><div class="muted" style="font-size:13px;max-height:220px;overflow:auto">${S.log.slice().reverse().map(esc).join('<br>')}</div></div>`;
};

VIEWS.sheets = () => {
  const list = sheetList();
  const sel = S.sheetSel || (S.sheetSel = { rules: true, st: true, tb: true });
  const box = s => `<label><input type="checkbox" data-c="sheetSel" data-x="${s.id}" ${sel[s.id] ? 'checked' : ''}> ${esc(s.title)}</label>`;
  const grp = (g, title, open = true) => { const l = list.filter(s => s.group === g); return l.length ? `<details ${open ? 'open' : ''}><summary><b>${title}</b> <span class="muted">${l.filter(s => sel[s.id]).length}/${l.length}</span></summary><div class="sheet-pick">${l.map(box).join('')}</div></details>` : ''; };
  return `${notesGuide()}${ratingGuide()}<div class="card"><h2>Листы A4</h2><p class="muted">Отметьте листы и нажмите «Печать» (на Android: Печать → Сохранить как PDF). Ниже — предпросмотр, его можно просто показывать.</p>
    <div class="sheet-pick">${list.filter(s => !s.group).map(box).join('')}</div>
    ${grp('base', 'Базовые сценарии')}${grp('custom', 'Кастомные сценарии', false)}
    <div class="row" style="margin-top:10px"><button class="btn pri" data-a="print">🖨 Печать выбранных</button><button class="btn ghost sm" data-a="sheetsNone">снять все</button></div></div>
    ${list.filter(s => sel[s.id]).map(s => `<div class="sheet-prev" data-sheet="${s.id}"><div class="sheet-scale">${s.html()}</div></div>`).join('')}`;
};

// ===================== РЕНДЕР =====================
const TABS = [['setup', '⚙ Игра'], ['reveal', '📱 Раздача'], ['grim', '📖 Гримуар'], ['night', '🌙 Ночь'], ['day', '☀ День'], ['sheets', '🖨 Листы и правила']];
function render() {
  $('#nav').innerHTML = TABS.map(([id, t]) => `<button class="${S.view === id ? 'on' : ''}" data-a="view" data-x="${id}">${t}</button>`).join('');
  $('#phase').textContent = S.phase === 'game' ? (S.isNight ? `🌙 Ночь ${S.night}` : `☀ День ${S.day}`) : 'подготовка';
  const y = window.scrollY;
  document.body.classList.toggle('locked', S.view === 'reveal' && S.assigned && S.revealIdx < S.players.length);
  $('#main').innerHTML = VIEWS[S.view]();
  if (S.view === 'sheets') scaleSheets();
  if (render.keepScroll) window.scrollTo(0, y);
  render.keepScroll = true;
  save();
}
function fitSheets(root) {
  root.querySelectorAll('.sheet.fixed').forEach(sh => {
    let fs = parseFloat(getComputedStyle(sh).fontSize);
    const foot = sh.querySelector(':scope > .sh-foot');
    const limit = () => foot ? foot.offsetTop - 4 : sh.clientHeight - 26;
    const bottom = () => Math.max(...[...sh.children].filter(c => c !== foot).map(c => c.offsetTop + c.offsetHeight));
    let guard = 0;
    while (bottom() > limit() && fs > 8.2 && guard++ < 60) { fs -= 0.3; sh.style.fontSize = fs + 'px'; }
  });
}
function scaleSheets() {
  fitSheets($('#main'));
  document.querySelectorAll('.sheet-prev').forEach(box => {
    const inner = box.querySelector('.sheet-scale'); const sh = inner.firstElementChild;
    const w = box.clientWidth; const sw = sh.offsetWidth; const k = Math.min(1, w / sw);
    inner.style.transform = `scale(${k})`; box.style.height = (inner.offsetHeight * k) + 'px';
  });
}
window.addEventListener('resize', () => { if (S && S.view === 'sheets') scaleSheets(); });

// ===================== ДЕЙСТВИЯ =====================
const A = {};
A.view = x => { S.view = x; render.keepScroll = false; closeModal(); render(); window.scrollTo(0, 0); };
A.closeModal = () => closeModal();
A.pickP = x => { const cb = pickCb; closeModal(); if (cb) cb(P(x)); };
A.pickR = x => { const cb = pickCb; closeModal(); if (cb) cb(x); };
A.roleInfo = x => {
  const r = ROLE[x]; if (!r) return;
  openModal(`${r.icon} ${esc(r.ru)} <span class="en">${esc(r.en)}</span>`, `<p>${teamLbl(r.team)} <span class="muted">${esc((EDITIONS.find(e => e.id === r.ed) || {}).en || '')}</span></p><p style="font-size:16px">${esc(r.ab)}</p>
    <div style="margin:6px 0 10px">${kindsHtml(x, true)}</div>
    ${r.setupNote ? `<div class="warn">${esc(r.setupNote)}</div>` : ''}${jinxHtml(jinxesFor(x))}${r.fn ? `<div class="note"><b>Первая ночь:</b> ${esc(r.fn)}</div>` : ''}${r.on ? `<div class="note"><b>Другие ночи:</b> ${esc(r.on)}</div>` : ''}${r.day ? `<div class="note"><b>Днём:</b> ${esc(r.day)}</div>` : ''}`);
};

// --- набор ---
A.useScript = x => {
  const s = SCRIPTS.find(z => z.id === x); if (!s) return;
  S.pool = [...s.roles]; S.scriptId = s.id;
  S.fabled = [...new Set((s.fabled || []).concat(S.fabled.filter(id => !SCRIPTS.some(z => (z.fabled || []).includes(id)))))];
  S.selected = S.selected.filter(id => S.pool.includes(id));
  if (jinxesAmong(S.pool).length && !S.fabled.includes('djinn')) S.fabled.push('djinn');
  refreshFakes(true); S.assigned = false; render();
  toast(`Сценарий <b>${esc(s.en)}</b>: ${s.roles.length} персонажей${s.fabled ? ', сказочники: ' + s.fabled.map(id => ROLE[id].ru).join(', ') : ''}. Нажмите «Новый случайный набор» или выберите роли вручную.`);
};
A.usePreset = x => {
  const [sid, gi] = x.split('|'); const s = SCRIPTS.find(z => z.id === sid); if (!s || !s.presets) return;
  const n = regular().length; const g = s.presets[+gi]; const ps = g && g.by[n];
  if (!ps) { toast(`Для ${n} игроков готового состава нет (есть для 5–8).`); return; }
  if (S.phase === 'game' && !confirm('Игра уже идёт. Заменить состав?')) return;
  S.selected = [...ps.roles];
  S.lunaticFake = null; S.marionetteFake = ps.marionetteFake || null; S.bluffs = ps.bluffs ? [...ps.bluffs] : [];
  refreshFakes(false); // оставит заданные Марионетку и блефы, остальное подберёт
  S.assigned = false; render();
  const jx = jinxesAmong(ps.roles);
  toast(`<b>${esc(g.name)} — «${esc(ps.name)}»</b>: ${esc(rolesRu(ps.roles))}.${jx.length ? ' Сглаз: ' + jx.map(jinxPair).join('; ') + '.' : ''} Теперь «Рассадить».`);
};
A.addScript = x => {
  const s = SCRIPTS.find(z => z.id === x); if (!s) return;
  S.pool = [...new Set([...S.pool, ...s.roles])]; S.scriptId = null;
  S.fabled = [...new Set([...S.fabled, ...(s.fabled || [])])];
  render();
};
A.toggleEd = x => {
  const ids = ROLES.filter(r => r.ed === x).map(r => r.id);
  const all = ids.every(id => S.pool.includes(id));
  S.pool = all ? S.pool.filter(id => !ids.includes(id)) : [...new Set([...S.pool, ...ids])];
  render();
};
A.editPool = () => {
  const body = ['tb', 'bmr', 'snv', 'exp', 'tf', 'sic'].map(ed => {
    const e = EDITIONS.find(z => z.id === ed);
    return `<h3 style="margin:10px 0 4px">${esc(e.en)} <span class="muted" style="font-weight:400">${esc(e.ru)}</span></h3><div class="pgrid">${ROLES.filter(r => r.ed === ed).map(r => `<button class="pbtn ${S.pool.includes(r.id) ? 'on' : ''}" data-a="poolToggle" data-x="${r.id}">${rtok(r.id)}<span>${esc(r.ru)}<br><small class="muted">${TEAMS[r.team].one}</small></span></button>`).join('')}</div>`;
  }).join('');
  openModal('Персонажи в наборе', `<p class="muted">Отмеченные могут попасть в игру и на лист «Ваш набор».</p>${body}<div class="row" style="margin-top:12px"><button class="btn pri" data-a="closeModal">Готово</button></div>`);
};
A.poolToggle = (x, el) => {
  if (S.pool.includes(x)) S.pool = S.pool.filter(id => id !== x); else S.pool.push(x);
  S.scriptId = null; el.classList.toggle('on'); render();
};

// --- игроки ---
A.setCount = x => {
  if (S.phase === 'game' && !confirm('Игра уже идёт. Изменить число игроков?')) return;
  const n = +x; let regs = regular();
  while (regs.length < n) { S.players.push(mkPlayer('Игрок ' + (regs.length + 1))); regs = regular(); }
  while (regs.length > n) { const last = regs[regs.length - 1]; S.players = S.players.filter(p => p !== last); regs = regular(); }
  S.assigned = false; render();
};
A.addPl = () => { S.players.push(mkPlayer('Игрок ' + (S.players.length + 1))); S.assigned = false; render(); };
A.addTrav = () => { S.players.push(mkPlayer('Странник ' + (S.players.filter(p => p.trav).length + 1), true)); render(); };
A.delPl = x => { const p = P(x); if (!p) return; if (S.phase === 'game' && !confirm(`Удалить ${p.name} из игры?`)) return; S.players = S.players.filter(q => q.id !== x); if (!p.trav) S.assigned = false; render(); };
A.movePl = x => { const [id, d] = x.split('|'); const i = S.players.findIndex(p => p.id === id); const j = i + (+d); if (j < 0 || j >= S.players.length) return; [S.players[i], S.players[j]] = [S.players[j], S.players[i]]; render(); };
A.travAlign = x => { const [id, a] = x.split('|'); P(id).align = a; render(); };
A.travHelp = () => openModal('Странники', `<p><b>Странник</b> — игрок, который приходит в игру позже или уйдёт раньше конца. Он не занимает место в распределении (Горожане/Изгои/Приспешники/Демон).</p>
  <ul class="tight"><li>Его персонаж известен всем (объявляется открыто), но <b>сторону</b> (добрый/злой) знает только он и Рассказчик. Злой странник узнаёт Демона.</li>
  <li>Странника не казнят, а <b>изгоняют</b>: любой может предложить изгнание, голосуют все, включая мёртвых (без траты голоса), нужно большинство живых.</li>
  <li>Если странник уходит — он просто покидает игру.</li></ul><p class="muted">Если таких игроков нет — странники не нужны.</p>`);

// --- выбор ролей ---
A.toggleRole = x => {
  if (S.selected.includes(x)) S.selected = S.selected.filter(id => id !== x); else S.selected.push(x);
  if (x === 'godfather' && S.selected.includes(x)) S.opt.godfather = 1;
  refreshFakes(); S.assigned = false; render();
};
A.randFill = () => { randomFill(false); render(); };
A.randNew = () => { randomFill(true); render(); };
A.clearSel = () => { S.selected = []; refreshFakes(); S.assigned = false; render(); };
A.optSet = x => { const [k, v] = x.split('|'); S.opt[k] = +v; S.assigned = false; render(); };
A.gfMod = x => { S.opt.godfather = +x; S.assigned = false; render(); };
A.sentMod = x => { S.opt.sentinel = +x; S.assigned = false; render(); };
A.regenBluffs = () => { regenBluffs(true); render(); };
A.drunkMode = x => {
  S.drunkMode = x;
  if (x === 'force' && !S.selected.includes('drunk')) { S.selected.push('drunk'); refreshFakes(); S.assigned = false; toast('Пьяница добавлен. Нажмите «Дополнить случайно», чтобы подогнать остальной состав под правила.'); }
  if (x === 'never' && S.selected.includes('drunk')) { S.selected = S.selected.filter(id => id !== 'drunk'); delete S.pins.drunk; refreshFakes(); S.assigned = false; toast('Пьяница убран из игры. Нажмите «Дополнить случайно», чтобы добрать роль.'); }
  render();
};
A.drunkFakeRand = () => { S.drunkFakeLock = false; S.drunkFake = null; refreshFakes(); for (const p of playersWith('drunk')) p.fake = S.drunkFake; render(); };
A.pinAdd = () => {
  const rid = $('#pinRole').value, pid = $('#pinPl').value;
  if (!rid || !pid) { toast('Выберите роль и игрока.'); return; }
  for (const [r, p] of Object.entries(S.pins)) if (p === pid) delete S.pins[r];
  S.pins[rid] = pid; S.assigned = false; render();
};
A.pinDel = x => { delete S.pins[x]; S.assigned = false; render(); };
A.toggleFab = x => { S.fabled = S.fabled.includes(x) ? S.fabled.filter(id => id !== x) : [...S.fabled, x]; render(); };

// --- рассадка ---
A.assign = () => { if (S.phase === 'game' && !confirm('Игра уже идёт. Перераздать роли? Гримуар и ход игры будут сброшены.')) return; if (S.phase === 'game') { S.phase = 'setup'; S.night = 0; S.isNight = false; S.day = 0; } assignSeats(); render(); };
A.swapPick = x => {
  if (!S.swapSel) { S.swapSel = x; render(); return; }
  if (S.swapSel === x) { S.swapSel = null; render(); return; }
  const a = P(S.swapSel), b = P(x); S.swapSel = null;
  if (a.trav || b.trav) { toast('Странников меняйте через их строку в списке игроков.'); render(); return; }
  [a.role, b.role] = [b.role, a.role]; applyRoleDefaults(a); applyRoleDefaults(b); autoReminders(); render();
};
A.reAuto = x => {
  const [pid, rid] = x.split('|'); const p = P(pid); const rm = p.rems.find(r => r.id === rid);
  pickPlayer(`Кому: ${esc(rm.t)}?`, q => {
    p.rems = p.rems.filter(r => r.id !== rid); q.rems.push(rm);
    if (rm.t === 'Злой горожанин') { p.align = sideOfRole(p.role) || 'good'; q.align = 'evil'; }
    render();
  }, q => !q.trav && (rm.t !== 'Злой горожанин' || teamOf(q.role) === 'townsfolk'));
};
A.reLunaMin = () => {
  const lun = playersWith('lunatic')[0]; const m = countSel().minion || 1;
  S.lunaFake.minions = shuffle(S.players.filter(p => p !== lun && !p.trav)).slice(0, m).map(p => p.id); render();
};
function startGame() { S.phase = 'game'; S.night = 1; S.isNight = true; S.day = 0; S.nightDone = {}; S.nightDeaths = []; S.today = { noms: [], deaths: [], executed: null }; S.lastDay = null; S.log = []; log('игра началась'); }
A.startReveal = () => { const pr = setupProblems(); if (pr.length && !confirm('Есть проблемы:\n• ' + pr.join('\n• ') + '\n\nПродолжить?')) return; S.revealIdx = 0; S.revealShow = false; startGame(); A.view('reveal'); };
A.startNoReveal = () => { startGame(); A.view('night'); };
A.revealShow = () => { S.revealShow = true; render(); };
A.revealNext = () => { S.revealShow = false; S.revealIdx++; render(); window.scrollTo(0, 0); };
A.revealPrev = () => { S.revealShow = false; S.revealIdx = Math.max(0, S.revealIdx - 1); render(); };
A.revealSkip = () => { S.revealShow = false; S.revealIdx++; render(); };
A.revealRestart = () => { S.revealIdx = 0; S.revealShow = false; render(); };
A.toNight = () => A.view('night');
A.revealExit = () => { if (confirm('Выйти из раздачи? Это кнопка для Рассказчика: дальше будет виден гримуар.')) { S.revealIdx = S.players.length; A.view('night'); } };
A.resetGame = () => { if (!confirm('Начать новую игру? Игроки и набор сохранятся, роли и ход игры — сбросятся.')) return; S = newState(S); render(); };
A.resetAll = () => { if (!confirm('Сбросить ВСЁ, включая имена игроков?')) return; S = newState(); render(); };

// --- гримуар ---
A.grimPub = x => { S.grimPublic = x === '1'; render(); };
A.grimLayout = x => { S.grimLayout = x; render(); };
A.pubTap = () => { };
A.player = x => {
  const p = P(x); if (!p) return;
  const allIds = ROLES.filter(r => !['fabled', 'loric'].includes(r.team)).map(r => r.id);
  const opt = (sel, withEmpty) => (withEmpty ? '<option value="">— как настоящая —</option>' : '') + BASE_TEAMS.concat(['traveller']).map(t => `<optgroup label="${TEAMS[t].ru}">${allIds.filter(id => teamOf(id) === t).map(id => `<option value="${id}" ${sel === id ? 'selected' : ''}>${esc(ROLE[id].ru)}</option>`).join('')}</optgroup>`).join('');
  const r = ROLE[p.role];
  const m = malf(p);
  openModal(`${rtok(p.role)} ${esc(p.name)} <small class="muted">#${seat(p)}</small>`, `
    ${r ? `<p><b>${esc(r.ru)}</b> <span class="en">${esc(r.en)}</span> ${teamLbl(r.team)} ${kindsHtml(r.id)}<br><span class="muted">${esc(r.ab)}</span></p>` : ''}
    ${m.length ? `<div class="warn">⚠ Способность не работает: ${m.join(', ')}</div>` : ''}
    <div class="row" style="margin:8px 0"><button class="btn ${p.alive ? 'dark' : 'pri'}" data-a="pKill" data-x="${p.id}">${p.alive ? '☠ Умер' : '↺ Ожил'}</button>
      ${!p.alive ? `<button class="btn" data-a="pGhost" data-x="${p.id}">${p.ghost ? 'Голос мёртвого: есть' : 'Голос мёртвого: потрачен'}</button>` : ''}
      <button class="chip ${p.align === 'good' ? 'red on' : ''}" data-a="pAlign" data-x="${p.id}|good">добрый</button><button class="chip ${p.align === 'evil' ? 'blk on' : ''}" data-a="pAlign" data-x="${p.id}|evil">злой</button></div>
    <h3 style="font-size:13px;color:var(--muted);margin:10px 0 4px">НАПОМИНАНИЯ</h3>
    <div class="chips">${p.rems.map(rm => `<button class="chip on" data-a="pRemDel" data-x="${p.id}|${rm.id}">${esc(rm.t)}${rm.src && ROLE[rm.src] ? ' · ' + esc(ROLE[rm.src].ru) : ''} ✕</button>`).join('') || '<span class="muted">нет</span>'}</div>
    <div class="row" style="margin-top:6px"><button class="btn sm" data-a="pRemAdd" data-x="${p.id}">+ Напоминание</button></div>
    <h3 style="font-size:13px;color:var(--muted);margin:12px 0 4px">ПЕРСОНАЖ</h3>
    <div class="row"><label>Настоящий: <select data-c="pRole" data-x="${p.id}">${opt(p.role)}</select></label></div>
    <div class="row" style="margin-top:6px"><label>Игрок думает, что он: <select data-c="pFake" data-x="${p.id}">${opt(p.fake, true)}</select></label></div>
    <div class="row" style="margin-top:6px"><label>Имя: <input type="text" value="${esc(p.name)}" data-c="pname" data-x="${p.id}"></label></div>
    <div class="row" style="margin-top:12px"><button class="btn" data-a="pReveal" data-x="${p.id}">📱 Показать роль игроку</button><button class="btn sm" data-a="movePl" data-x="${p.id}|-1">← место</button><button class="btn sm" data-a="movePl" data-x="${p.id}|1">место →</button><button class="btn sm ghost" data-a="delPl" data-x="${p.id}">Удалить</button></div>`);
};
A.pKill = x => { const p = P(x); closeModal(); if (p.alive) kill(p, 'other'); else revive(p); };
A.pGhost = x => { const p = P(x); p.ghost = !p.ghost; render(); A.player(x); };
A.pAlign = x => { const [id, a] = x.split('|'); P(id).align = a; render(); A.player(id); };
A.pRemDel = x => { const [id, rid] = x.split('|'); const p = P(id); p.rems = p.rems.filter(r => r.id !== rid); render(); A.player(id); };
A.pRemAdd = x => remPicker(P(x));
A.pReveal = x => { closeModal(); showScreen(revealCardHtml(P(x))); };
function remPicker(p, onlyRole) {
  const srcIds = [...new Set(S.players.flatMap(q => [q.role, q.fake]).filter(Boolean).concat(S.fabled))].filter(id => onlyRole ? id === onlyRole : true);
  const items = [];
  for (const id of srcIds) for (const rm of (ROLE[id].rem || [])) items.push({ t: rm[0], eff: rm[1], clear: rm[2], src: id });
  if (!onlyRole) for (const rm of GENERIC_REMINDERS) items.push({ t: rm[0], eff: rm[1], clear: rm[2], src: '' });
  pickMulti = items;
  openModal(`Напоминание → ${esc(p.name)}`, `<div class="pgrid">${items.map((it, i) => `<button class="pbtn" data-a="remChosen" data-x="${p.id}|${i}">${it.src ? rtok(it.src) : '<span class="rt t-none">📌</span>'}<span>${esc(it.t)}<br><small class="muted">${it.src ? esc(ROLE[it.src].ru) : 'общее'}${it.clear === 'dusk' ? ' · до заката' : ''}</small></span></button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input type="text" id="customRem" placeholder="Свой текст…" style="flex:1"><button class="btn" data-a="remCustom" data-x="${p.id}">Добавить</button></div>`);
}
A.remChosen = x => { const [pid, i] = x.split('|'); const it = pickMulti[+i]; const p = P(pid); addRem(p, it.t, it.eff, it.clear, it.src); closeModal(); render(); };
A.remCustom = x => { const t = ($('#customRem').value || '').trim(); if (!t) return; addRem(P(x), t, 'info', 'manual', ''); closeModal(); render(); };

// --- ночь ---
A.stepDone = x => { S.nightDone[x] = !S.nightDone[x]; render(); };
A.stepRem = x => {
  const [rid, i] = x.split('|'); const rm = ROLE[rid].rem[+i];
  pickPlayer(`Кому положить «${esc(rm[0])}»?`, p => { addRem(p, rm[0], rm[1], rm[2], rid); render(); });
};
A.nightKill = () => pickPlayer('Кто умирает?', p => kill(p, 'night'), p => p.alive);
A.revivePick = () => pickPlayer('Кто оживает?', p => revive(p), p => !p.alive);
A.changeRolePick = () => pickPlayer('Чей персонаж меняется?', p => {
  pickRole(`Новый персонаж для ${esc(p.name)}`, id => {
    p.role = id; if (!p.trav) p.align = sideOfRole(id) || p.align; p.fake = null; log(`${p.name} теперь ${ROLE[id].ru}`);
    toast(`${esc(p.name)} теперь <b>${esc(ROLE[id].ru)}</b>. Не забудьте разбудить и показать «Ты —» (кнопка «🃏 Показать игроку»). Сторону при необходимости смените в гримуаре.`);
    render();
  }, ROLES.filter(r => !['fabled', 'loric'].includes(r.team)).map(r => r.id));
});
A.alignPick = () => pickPlayer('Чья сторона меняется?', p => {
  p.align = p.align === 'evil' ? 'good' : 'evil'; log(`${p.name} теперь ${p.align === 'evil' ? 'злой' : 'добрый'}`);
  toast(`${esc(p.name)} теперь <b>${p.align === 'evil' ? 'злой' : 'добрый'}</b>. Разбудите и покажите «Ты ${p.align === 'evil' ? 'злой' : 'добрый'}».`); render();
});
A.screen = x => {
  if (x === 'minion') screenMinion(); else if (x === 'demon') screenDemon(false);
  else if (x === 'bluffs') showScreen(`<div class="show-title">Эти персонажи не в игре</div><div class="show-tokens">${S.bluffs.map(showTok).join('')}</div>`);
  else screenDemon(true);
};
A.dawn = () => {
  S.isNight = false; S.day = S.night; S.lastNightDeaths = [...S.nightDeaths];
  S.today = { noms: [], deaths: [], executed: null }; S.peek = false;
  log('рассвет'); A.view('day');
};
A.peekNight = () => { S.peek = !S.peek; render(); };

// --- день ---
let nomDraft = null;
A.newNom = () => {
  const nominated = S.today.noms.map(n => n.nominee), nominators = S.today.noms.map(n => n.nominator);
  pickPlayer('Кто номинирует?', a => {
    const warn = [];
    if (!a.alive) warn.push('Мёртвые не номинируют.');
    if (nominators.includes(a.id)) warn.push('Этот игрок уже номинировал сегодня.');
    if (a.rems.some(r => r.t === 'Проклят')) warn.push('Игрок ПРОКЛЯТ Ведьмой — умирает, если номинирует (если Ведьма в силе)!');
    if (warn.length) toast('⚠ ' + warn.join('<br>'), 8000);
    pickPlayer(`${esc(a.name)} номинирует…`, b => {
      const w2 = [];
      if (nominated.includes(b.id)) w2.push('Этого игрока уже номинировали сегодня.');
      if (b.role === 'virgin' && !b.rems.some(r => r.eff === 'noab')) w2.push(`Номинирована ДЕВА (впервые): если ${esc(a.name)} — Горожанин (${esc(roleStatusLine(a))}), он немедленно казнён${isMalf(b) ? ' — но Девственница пьяна/отравлена!' : ''}. Положите Девственнице «Без способности».`);
      if (b.trav) w2.push('Номинирован странник — это изгнание: голосуют все, включая мёртвых, без траты голоса.');
      if (w2.length) toast('⚠ ' + w2.join('<br>'), 12000);
      nomDraft = { nominator: a.id, nominee: b.id, voters: [] };
      openVote();
    }, q => true);
  }, q => true);
};
function voteWeight(p) { if (p.rems.some(r => r.t === '3 голоса')) return 3; if (p.rems.some(r => r.t === 'Минус голос')) return -1; return 1; }
function openVote() {
  const b = P(nomDraft.nominee); const n = S.players.length; const i0 = S.players.indexOf(b);
  const order = Array.from({ length: n }, (_, k) => S.players[(i0 + 1 + k) % n]);
  const cnt = nomDraft.voters.reduce((s, id) => s + voteWeight(P(id)), 0);
  const butler = playersWith('butler')[0];
  const master = S.players.find(p => p.rems.some(r => r.t === 'Хозяин'));
  const rows = order.map(p => {
    const can = p.alive || p.ghost || b.trav;
    const on = nomDraft.voters.includes(p.id);
    const w = voteWeight(p);
    let extra = '';
    if (!p.alive) extra += p.ghost ? ' · мёртв, голос есть' : ' · мёртв, голос потрачен';
    if (w === 3) extra += ' · ×3'; if (w === -1) extra += ' · −1';
    if (butler && p === butler && master && !nomDraft.voters.includes(master.id)) extra += ' · ⚠ хозяин не голосует';
    return `<div class="vote-row ${on ? 'on' : ''} ${can ? '' : 'dis'}" data-a="voteTog" data-x="${p.id}"><span class="vbox">${on ? '✋' : ''}</span><div><b>${esc(p.name)}</b> <small class="muted">#${seat(p)}${extra}</small></div></div>`;
  }).join('');
  const evilOnly = inPlay('legion') && nomDraft.voters.length && nomDraft.voters.every(id => P(id).align === 'evil');
  const vNotes = [];
  if (playersWith('zealot').some(p => p.alive) && aliveCount() >= 5) vNotes.push('📢 Фанатик обязан голосовать.');
  if (playersWith('organgrinder').some(p => p.alive && !p.rems.some(r => r.eff === 'drunk') && !isMalf(p))) vNotes.push('🐒 Шарманщик: голосуют с закрытыми глазами, число голосов не объявляйте.');
  if (playersWith('vizier').some(p => p.alive && !isMalf(p))) vNotes.push('🪬 Визирь: если голосовал добрый игрок, он может сразу утвердить казнь.');
  if (playersWith('banshee').some(p => p.rems.some(r => r.t === 'Голос ×2'))) vNotes.push('👻 Банши голосует дважды.');
  openModal(`Голосование: ${esc(b.name)}`, `<p class="muted">Порядок — по часовой стрелке, начиная после номинированного. Нужно для казни: <b>${needVotes()}</b>.</p>${evilOnly ? '<div class="bad">🖐️ Голосовали только злые — Легион: объявите <b>0 голосов</b>.</div>' : ''}${vNotes.length ? `<div class="note">${vNotes.join('<br>')}</div>` : ''}
    ${rows}<div class="row mfoot" style="justify-content:space-between"><div style="font-size:26px;font-weight:800">${cnt} <small class="muted" style="font-size:13px">голосов</small></div>
    <button class="btn pri" data-a="voteSave">Записать</button></div>`);
}
A.voteTog = x => { const v = nomDraft.voters; const i = v.indexOf(x); if (i >= 0) v.splice(i, 1); else v.push(x); openVote(); };
A.voteSave = () => {
  const b = P(nomDraft.nominee);
  const cnt = nomDraft.voters.reduce((s, id) => s + voteWeight(P(id)), 0);
  const ghostUsed = [];
  if (!b.trav) for (const id of nomDraft.voters) { const p = P(id); if (!p.alive && p.ghost) { p.ghost = false; ghostUsed.push(id); } }
  S.today.noms.push({ ...nomDraft, count: cnt, ghostUsed });
  log(`${P(nomDraft.nominator).name} → ${b.name}: ${cnt}`);
  const W = [];
  if (S.today.noms.length === 1 && inPlay('gunslinger')) W.push('Стрелок может застрелить одного из голосовавших.');
  closeModal(); if (W.length) toast(W.join('<br>')); render();
};
A.delNom = x => { const n = S.today.noms[+x]; for (const id of n.ghostUsed || []) { const p = P(id); if (p) p.ghost = true; } S.today.noms.splice(+x, 1); render(); };
function execute(p) {
  if (S.today.executed && !confirm('Сегодня уже была казнь. Казнить ещё раз (например, Мясник)?')) return;
  S.today.executed = p.id; S.today.execRole = p.role; log(`казнь: ${p.name}`);
  if (p.align === 'good') S.goodExecs = (S.goodExecs || 0) + 1;
  kill(p, 'exec');
}
A.execBlock = () => { const b = onBlock(); if (b) execute(P(b.nominee)); };
A.execAny = () => pickPlayer('Кого казнить?', p => execute(p), p => p.alive);
A.dayKill = () => pickPlayer('Кто умирает (не казнь)?', p => kill(p, 'day'), p => p.alive);
A.startNight = () => {
  if (!S.today.executed) {
    const warn = (S.players.some(p => p.role === 'vortox' && p.alive) ? '<p><b>⚠ ВОРТОКС: день без казни → побеждает зло!</b></p>' : '') + (aliveRegular() === 3 && playersWith('mayor').some(p => p.alive) ? '<p><b>⚠ Живы трое и Мэр: день без казни → побеждают добрые!</b></p>' : '');
    openModal('Сегодня не было казни', `<p>Завершить день без казни?</p>${warn}<div class="row" style="margin-top:12px"><button class="btn pri" data-a="forceNight" style="flex:1;padding:12px">🌙 Да, завершить день</button><button class="btn" data-a="closeModal" style="flex:1;padding:12px">Отмена</button></div>`);
    return;
  }
  endDay();
};
A.forceNight = () => { closeModal(); endDay(); };
function endDay() {
  const voters = S.today.noms.flatMap(n => n.voters).map(P).filter(Boolean);
  const nominators = S.today.noms.map(n => P(n.nominator)).filter(Boolean);
  S.lastDay = {
    executed: S.today.executed ? { pid: S.today.executed, role: S.today.execRole } : null,
    deaths: [...S.today.deaths], demonVoted: voters.some(p => teamOf(p.role) === 'demon'), minionNominated: nominators.some(p => teamOf(p.role) === 'minion'),
  };
  S.night++; S.isNight = true; S.nightDone = {}; S.nightDeaths = [];
  const cleared = [];
  for (const p of S.players) p.rems = p.rems.filter(r => { if (r.clear === 'dusk') { cleared.push(`${r.t} (${p.name})`); return false; } return true; });
  S.cleared = cleared; log('ночь ' + S.night);
  A.view('night');
};

// --- карточки ---
let card = null;
A.cardFor = x => { card = { tpl: '', roles: [], players: [], num: null, text: '' }; if (x && ROLE[x] && ROLE[x].info) card.tpl = ''; cardModal(); };
A.cardOpen = () => { card = { tpl: '', roles: [], players: [], num: null, text: '' }; cardModal(); };
function cardModal() {
  const roleIds = [...new Set(S.pool.concat(S.players.map(p => p.role).filter(Boolean)))];
  openModal('🃏 Показать игроку', `
    <h3 style="font-size:13px;color:var(--muted);margin:2px 0 4px">ТЕКСТ</h3><div class="chips">${INFO_CARDS.map(t => `<button class="chip ${card.tpl === t ? 'on' : ''}" data-a="cTpl" data-x="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <h3 style="font-size:13px;color:var(--muted);margin:10px 0 4px">ПЕРСОНАЖИ</h3><div class="chips">${roleIds.map(id => `<button class="chip ${card.roles.includes(id) ? 'on' : ''}" data-a="cRole" data-x="${id}">${ROLE[id].icon} ${esc(ROLE[id].ru)}</button>`).join('')}</div>
    <h3 style="font-size:13px;color:var(--muted);margin:10px 0 4px">ИГРОКИ</h3><div class="chips">${S.players.map(p => `<button class="chip ${card.players.includes(p.id) ? 'on' : ''}" data-a="cPl" data-x="${p.id}">${esc(p.name)}</button>`).join('')}</div>
    <h3 style="font-size:13px;color:var(--muted);margin:10px 0 4px">ЧИСЛО</h3><div class="chips">${Array.from({ length: 10 }, (_, i) => `<button class="chip ${card.num === i ? 'on' : ''}" data-a="cNum" data-x="${i}">${i}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input type="text" id="cText" placeholder="Свой текст (необязательно)" value="${esc(card.text)}" style="flex:1"></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-a="cShow" style="flex:1;padding:12px">📱 Показать на весь экран</button></div>`);
}
const keepText = () => { const el = $('#cText'); if (el) card.text = el.value; };
A.cTpl = x => { keepText(); card.tpl = card.tpl === x ? '' : x; cardModal(); };
A.cRole = x => { keepText(); card.roles = card.roles.includes(x) ? card.roles.filter(i => i !== x) : [...card.roles, x]; cardModal(); };
A.cPl = x => { keepText(); card.players = card.players.includes(x) ? card.players.filter(i => i !== x) : [...card.players, x]; cardModal(); };
A.cNum = x => { keepText(); card.num = card.num === +x ? null : +x; cardModal(); };
A.cShow = () => {
  keepText(); closeModal();
  let h = '';
  if (card.tpl) h += `<div class="show-title">${esc(card.tpl)}</div>`;
  if (card.text) h += `<div class="show-sub" style="font-size:26px">${esc(card.text)}</div>`;
  if (card.roles.length) h += `<div class="show-tokens">${card.roles.map(showTok).join('')}</div>`;
  if (card.players.length) h += `<div class="show-players">${card.players.map(id => `<span>${esc(P(id).name)}</span>`).join('')}</div>`;
  if (card.num !== null) h += `<div class="show-num">${card.num}</div>`;
  showScreen(h || '<div class="show-title">…</div>');
};

// --- приватность, печать ---
A.shield = () => { $('#shield').hidden = false; };
A.unshield = () => { $('#shield').hidden = true; };
A.sheetsNone = () => { S.sheetSel = {}; render(); };
A.print = () => {
  const list = sheetList().filter(s => S.sheetSel[s.id]);
  if (!list.length) { toast('Отметьте хотя бы один лист.'); return; }
  const pa = $('#print-area');
  pa.innerHTML = list.map(s => s.html()).join('');
  pa.style.cssText = 'display:block;position:absolute;left:-10000px;top:0';
  fitSheets(pa);
  pa.style.cssText = '';
  setTimeout(() => window.print(), 50);
};

// ===================== СОБЫТИЯ =====================
document.addEventListener('click', e => {
  if (e.target.closest('#show')) { $('#show').hidden = true; return; }
  if (e.target.id === 'modal') { closeModal(); return; }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const f = A[el.dataset.a]; if (f) { e.preventDefault(); e.stopPropagation(); f(el.dataset.x, el, e); }
});
document.addEventListener('change', e => {
  const el = e.target; const c = el.dataset && el.dataset.c; if (!c) return;
  const x = el.dataset.x;
  if (c === 'pname') { const p = P(x); if (p) p.name = el.value.trim() || p.name; save(); return; }
  if (c === 'travRole') { P(x).role = el.value || null; P(x).fake = null; render(); return; }
  if (c === 'drunkFake') { S.drunkFake = el.value || null; S.drunkFakeLock = !!el.value; regenBluffs(); for (const p of playersWith('drunk')) p.fake = S.drunkFake; render(); return; }
  if (c === 'drunkWho') { if (el.value) { for (const [r, p] of Object.entries(S.pins)) if (p === el.value) delete S.pins[r]; S.pins.drunk = el.value; } else delete S.pins.drunk; S.assigned = false; render(); return; }
  if (c === 'marionetteFake') { S.marionetteFake = el.value || null; for (const p of playersWith('marionette')) p.fake = S.marionetteFake; regenBluffs(); render(); return; }
  if (c === 'alchMinion') { S.alchMinion = el.value || null; render(); return; }
  if (c === 'boffinAbility') { S.boffinAbility = el.value || null; render(); return; }
  if (c === 'lunaticFake') { S.lunaticFake = el.value || null; for (const p of playersWith('lunatic')) p.fake = S.lunaticFake; render(); return; }
  if (c === 'bluff') { S.bluffs[+x] = el.value || null; S.bluffs = S.bluffs.map(v => v || null); render(); return; }
  if (c === 'showAb') { S.showAb = el.checked; render(); return; }
  if (c === 'pRole') { const p = P(x); p.role = el.value; if (!p.trav) p.align = sideOfRole(p.role) || p.align; log(`${p.name}: персонаж → ${ROLE[p.role].ru}`); render(); A.player(x); return; }
  if (c === 'pFake') { const p = P(x); p.fake = el.value || null; render(); A.player(x); return; }
  if (c === 'sheetSel') { S.sheetSel[x] = el.checked; render(); return; }
});
window.addEventListener('afterprint', () => { $('#print-area').innerHTML = ''; });

function boot() {
  S = load() || newState();
  if (!S.sheetSel) S.sheetSel = { rules: true, st: true, tb: true };
  if (!S.pins) S.pins = {}; if (!S.drunkMode) S.drunkMode = 'auto';
  render.keepScroll = false;
  render();
}
