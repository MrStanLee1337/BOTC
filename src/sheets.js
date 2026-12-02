// ===================== ЛИСТЫ A4 =====================
const TEAM_NOTE = {
  townsfolk: 'добрые · полезные способности', outsider: 'добрые · способности скорее мешают',
  minion: 'злые · помогают Демону, знают его', demon: 'злой · убивает по ночам',
  traveller: 'роль известна всем, мировоззрение знает Рассказчик', fabled: 'открытые правила Рассказчика',
  loric: 'экспериментальные правила, меняющие формат партии',
};
function shRows(ids, cols) {
  return `<div class="sh-grid ${cols === 3 ? 'three' : ''}">${ids.map(id => {
    const r = ROLE[id];
    return `<div class="sr"><span class="ic ${r.team}">${r.icon}</span><div><b>${esc(r.ru)}</b> <span class="e">${esc(r.en)}</span> <span class="k">${(r.kinds || []).map(k => KINDS[k].ic).join(' ')}</span><span class="t">${esc(r.ab)}</span></div></div>`;
  }).join('')}</div>`;
}
function shTeams(ids, cols) {
  return ['townsfolk', 'outsider', 'minion', 'demon', 'traveller', 'fabled', 'loric'].map(t => {
    const l = ids.filter(id => teamOf(id) === t); if (!l.length) return '';
    return `<div class="sh-team c-${t}"><span>${TEAMS[t].ru}</span><small>${TEAM_NOTE[t]}</small></div>${shRows(l, cols)}`;
  }).join('');
}
function shLegend() {
  return `<div class="sh-legend">${KIND_ORDER.map(k => `<span><b>${KINDS[k].ic}</b> ${esc(KINDS[k].ru)}</span>`).join(' · ')}</div>`;
}
function shJinx(ids) {
  const js = jinxesAmong(ids); if (!js.length) return '';
  return `<div class="box" style="margin-top:2.5mm"><b>🧞 Сглазы</b> — особые правила для пар персонажей (Сказочник «Джинн»):<ul style="margin:.6mm 0 0">${js.map(j => `<li><b>${esc(ROLE[j.a].ru)} + ${esc(ROLE[j.b].ru)}:</b> ${esc(j.t)}</li>`).join('')}</ul></div>`;
}
function shSetupTable() {
  const ns = Object.keys(SETUP_TABLE).map(Number);
  const row = (lbl, cls, i) => `<tr><th class="${cls}" style="text-align:left">${lbl}</th>${ns.map(n => `<td>${SETUP_TABLE[n][i]}</td>`).join('')}</tr>`;
  return `<table class="st"><tr><th style="text-align:left">Игроков</th>${ns.map(n => `<th>${n}</th>`).join('')}</tr>${row('Горожане', 'tf', 0)}${row('Изгои', 'os', 1)}${row('Приспешники', 'mi', 2)}${row('Демон', 'de', 3)}</table>`;
}
function nightLine(ids, first) {
  const set = new Set(ids);
  const order = first ? FIRST_NIGHT : OTHER_NIGHT;
  const names = [];
  for (const id of order) {
    if (first && id === 'minioninfo') { names.push('<b>Приспешники</b>'); continue; }
    if (first && id === 'demoninfo') { names.push('<b>Демон</b>'); continue; }
    if (SPECIAL_STEPS[id] || !set.has(id)) continue;
    const r = ROLE[id]; if (first ? r.fn : r.on) names.push(esc(r.ru));
  }
  return names.join(' → ');
}
function scriptSheet(sc) {
  const ids = sc.roles.concat(sc.fabled || []);
  const ed = EDITIONS.find(z => z.id === sc.id);
  const note = sc.note ? sc.note + ' ' : ed ? ed.note + ' ' : (sc.roles.some(id => ROLE[id].ed === 'exp') ? 'Кастомный сценарий с экспериментальными персонажами. ' : 'Кастомный сценарий. ');
  return `<div class="sheet fixed" style="font-size:9.4pt">
    <div class="sh-head"><div><div class="sh-title" style="${sc.en.length > 24 ? 'font-size:17pt' : ''}">${esc(sc.en)}</div><div class="sh-sub">${esc(sc.ru)}${sc.author ? ' · автор: ' + esc(sc.author) : ''}</div><div class="sh-note">${esc(note)}* — не в первую ночь.</div>${shLegend()}</div>${shSetupTable()}</div>
    ${shTeams(ids, 2)}${shJinx(ids)}
    <div class="sh-foot"><div><b>Первая ночь:</b> ${nightLine(ids, true)}</div><div style="margin-top:1mm"><b>Другие ночи:</b> ${nightLine(ids, false)}</div></div>
  </div>`;
}
function travSheet() {
  const tr = ROLES.filter(r => r.team === 'traveller').map(r => r.id);
  return `<div class="sheet fixed" style="font-size:9pt">
    <div class="sh-head"><div><div class="sh-title">Странники</div><div class="sh-sub">Travellers</div>
    <div class="sh-note">Странник — игрок, который входит в уже начавшуюся игру или уйдёт раньше. Его персонажа объявляют всем, мировоззрение знают только он и Рассказчик; злой Странник узнаёт Демона. Странник не занимает место в составе и не учитывается при проверке «двое живых».<br>Странника не казнят, а <b>изгоняют</b>: это не номинация; поддержать изгнание могут живые и мёртвые (даже потратившие голос); за день можно изгнать нескольких. Изгнанный умирает.</div>${shLegend()}</div></div>
    ${shTeams(tr, 2)}
  </div>`;
}
function fabLorSheet() {
  const fb = ROLES.filter(r => r.team === 'fabled').map(r => r.id);
  const lr = ROLES.filter(r => r.team === 'loric').map(r => r.id);
  return `<div class="sheet fixed" style="font-size:9pt">
    <div class="sh-head"><div><div class="sh-title">Сказочники и Летописцы</div><div class="sh-sub">Fabled & Loric</div>
    <div class="sh-note"><b>Сказочники</b> не принадлежат игрокам: Рассказчик открыто добавляет их для баланса, доступности, темпа или из-за несовместимости ролей.<br><b>Летописцы</b> заранее меняют устройство всей партии — раздачу, информацию, правила речи. Перед игрой группа должна согласиться на такое отклонение от обычных правил.</div>${shLegend()}</div></div>
    ${shTeams(fb, 2)}${shTeams(lr, 2)}
  </div>`;
}
function customSheet() {
  const ids = S.pool.slice().sort((a, b) => ROLES.indexOf(ROLE[a]) - ROLES.indexOf(ROLE[b]));
  const jx = jinxesAmong(ids);
  const many = ids.length > 26 || (ids.length > 20 && jx.length > 0);
  const sc = SCRIPTS.find(z => z.id === S.scriptId);
  const eds = sc ? sc.en : EDITIONS.filter(e => ids.some(id => ROLE[id].ed === e.id)).map(e => e.en).join(' + ');
  return `<div class="sheet ${many ? 'flow' : 'fixed'}" style="${many ? 'font-size:7.6pt' : ''}">
    <div class="sh-head"><div><div class="sh-title">Ваш набор</div><div class="sh-sub">${esc(eds)} · ${ids.length} персонажей</div><div class="sh-note">* — не в первую ночь.</div>${shLegend()}</div>${shSetupTable()}</div>
    ${shTeams(ids, many ? 3 : 2)}${shJinx(ids)}
    <div class="${many ? '' : 'sh-foot'}" style="${many ? 'margin-top:3mm;font-size:7pt;border-top:1px solid #999;padding-top:1.5mm' : ''}"><div><b>Первая ночь:</b> ${nightLine(ids, true)}</div><div style="margin-top:1mm"><b>Другие ночи:</b> ${nightLine(ids, false)}</div></div>
  </div>`;
}
function nightOrderSheet() {
  const ids = new Set(S.pool.concat(ROLES.filter(r => r.team === 'traveller' || r.team === 'fabled').map(r => r.id)).concat(S.players.map(p => p.role).filter(Boolean)));
  const items = (first) => {
    let k = 0;
    return (first ? FIRST_NIGHT : OTHER_NIGHT).map(id => {
      if (SPECIAL_STEPS[id]) {
        if (!first && (id === 'minioninfo' || id === 'demoninfo')) return '';
        const txt = { dusk: 'Все закрывают глаза.', minioninfo: '7+ игроков: Приспешники узнают Демона и друг друга.', demoninfo: '7+ игроков: Демон узнаёт Приспешников и 3 блефа.', dawn: 'Объявите умерших.' }[id];
        return `<div class="no-item"><span class="num">${++k}</span><span class="ic" style="background:#ddd;border-color:#ddd">${SPECIAL_STEPS[id].icon}</span><div><b>${SPECIAL_STEPS[id].ru}</b> — ${txt}</div></div>`;
      }
      if (!ids.has(id)) return '';
      const r = ROLE[id]; const t = first ? r.fn : r.on; if (!t) return '';
      return `<div class="no-item"><span class="num">${++k}</span><span class="ic ${r.team}">${r.icon}</span><div><b>${esc(r.ru)}</b> — ${esc(t)}</div></div>`;
    }).join('');
  };
  return `<div class="sheet flow" style="font-size:7.6pt">
    <div class="sh-head"><div><div class="sh-title">Порядок ночи</div><div class="sh-sub">для Рассказчика · по текущему набору (+ странники и сказочники)</div></div></div>
    <div class="cols2"><h4 style="margin-top:0">Первая ночь</h4><div class="no-list">${items(true)}</div>
    <h4>Другие ночи</h4><div class="no-list">${items(false)}</div></div>
  </div>`;
}
function wrapSecs(html) {
  const parts = html.split('<h4');
  return parts[0] + parts.slice(1).map(p => '<div class="sec"><h4' + p + '</div>').join('');
}
function rulesSheet() {
  return `<div class="sheet fixed" style="font-size:9.6pt">
  <div class="sh-head"><div><div class="sh-title">Кровь на Часовой башне</div><div class="sh-sub">Blood on the Clocktower · правила для игроков</div></div>${shSetupTable()}</div>
  <div class="cols2">${wrapSecs(`
  <h4 style="margin-top:0">Суть игры</h4>
  <p>В городе прячется <b>Демон</b>. По ночам он убивает, а днём жители решают, кого казнить. Две команды:</p>
  <ul><li><b class="tf">Добро (красные)</b> — <b class="tf">Горожане</b> с полезными способностями и <b class="os">Изгои</b>, чьи способности скорее мешают. Добрые не знают, кто есть кто.</li>
  <li><b class="mi">Зло (чёрные)</b> — <b class="mi">Приспешники</b> и <b class="de">Демон</b>. При 7+ игроках злые знают друг друга.</li></ul>
  <div class="box redbox"><b>Добро побеждает</b>, когда Демон мёртв.<br><b>Зло побеждает</b>, когда живыми остаются двое обычных игроков (Странники не считаются).<br>Особые условия персонажей важнее; если два условия срабатывают одновременно — побеждает добро.</div>
  <h4>Состав и раздача</h4>
  <p>Число Горожан, Изгоев, Приспешников и Демонов зависит от числа игроков (таблица справа вверху). Изменения в квадратных скобках, например [+2 Изгоя], тайно меняют состав. Каждый тайно берёт жетон: заявлять можно любую роль и лгать, но <b>показывать свой жетон нельзя</b>.</p>
  <h4>Первая ночь</h4>
  <p>При 7+ игроках Приспешники узнают Демона и друг друга, а Демон — Приспешников и 3 добрых персонажа не в игре для блефа. Затем роли со стартовой информацией узнают свои сведения. «Каждую ночь» включает первую ночь, «каждую ночь*» — нет.</p>
  <h4>Ночь</h4>
  <p>Все закрывают глаза. Рассказчик будит игроков по ночному порядку; отвечают жестами. Утром объявляют только, кто погиб, — не причину.</p>
  <h4>День</h4>
  <p>Говорите что угодно — правду, ложь или часть правды. Можно отходить для приватных разговоров. Рассказчик честно отвечает на вопросы о правилах, но не о тайнах партии. Номинации начинаются по объявлению Рассказчика.</p>
  <h4>Номинации и голосование</h4>
  <ul><li>Номинирует только <b>живой</b> игрок, один раз в день; каждого можно номинировать один раз в день.</li>
  <li>Рассказчик ведёт счёт по кругу: поднимите руку, когда счёт проходит ваше место.</li>
  <li>Кандидат попадает <b>на плаху</b>, если «за» не меньше половины живых (округление вверх) и больше, чем у текущего лидера. Ничья — на плахе никого.</li>
  <li>В конце дня казнят того, кто на плахе. Не больше одной казни в день.</li></ul>
  <h4>Казнь и смерть</h4>
  <p>Казнь и смерть — разные вещи: способность может сохранить казнённому жизнь. Мёртвые остаются в игре: говорят и побеждают с командой, но теряют способность, не номинируют и имеют <b>один последний голос</b>. Оживший игрок снова получает все права.</p>
  <h4>Пьянство, отравление, регистрация</h4>
  <p>Пьяный или отравленный игрок об этом не знает: способность не работает, сведения могут быть ложными. Некоторые персонажи (Затворник, Шпион) могут регистрироваться другой стороной или типом.</p>
  <h4>Безумие</h4>
  <p>Если вы «помешаны» на чём-то, вы должны убедительно это поддерживать. Иначе Рассказчик может вас казнить.</p>
  <h4>Странники, Сказочники, Летописцы</h4>
  <p><b>Странник</b> входит позже или уходит раньше: персонаж открыт, мировоззрение тайное. Его не казнят, а изгоняют. <b>Сказочники</b> и <b>Летописцы</b> — открытые дополнительные правила, которые объявляют перед игрой.</p>
  `)}</div></div>`;
}
function stSheet() {
  return `<div class="sheet fixed" style="font-size:9.6pt">
  <div class="sh-head"><div><div class="sh-title">Памятка Рассказчика</div><div class="sh-sub">то, что легко забыть</div></div></div>
  <div class="cols2">${wrapSecs(`
  <h4 style="margin-top:0">Подготовка</h4>
  <ul><li>Состав — по таблице на листе правил (5–15 игроков; Странники сверх этого).</li>
  <li>Изменения подготовки: <b>Барон +2</b>, <b>Крестный отец ±1</b>, <b>Фан Гу +1</b>, <b>Вигормортис −1</b> Изгой; <b>Аэронавт +0/+1</b>, <b>Отшельник −0/−1</b>, <b>Ксаан</b>: Изгоев = X; <b>Монстренок</b> и <b>Владыка Тифона</b>: +1 Приспешник; Сказочник <b>Привратник ±1</b>. Изгоев добавляют вместо Горожан.</li>
  <li>Переносите персонажей в гримуар по кругу в одном направлении и сверьте два соседства.</li>
  <li><b>Пьяница</b> получает жетон Горожанина, которого нет в игре. <b>Безумец</b> — жетон Демона.</li>
  <li>Назначьте: ложного Демона Гадалки (добрый игрок), внука Бабушки, доброго близнеца, 3 блефа (добрые не в игре).</li></ul>
  <h4>Первая ночь</h4>
  <ul><li>При <b>7+</b> игроках: Приспешники узнают Демона и друг друга; Демон — Приспешников и 3 блефа. При 5–6 — без этого (кроме Кукольника).</li>
  <li>Злые странники узнают Демона.</li><li>Информационные роли — по порядку ночи.</li></ul>
  <h4>Каждую ночь</h4>
  <ul><li>Сначала отравления/опьянения, потом защита, потом Демон, потом информация — так задан порядок.</li>
  <li>Мёртвые теряют способность (кроме тех, что срабатывают при смерти). Будить игрока «для вида» можно, но реального эффекта от пьяного, отравленного или мёртвого нет.</li>
  <li>Утром объявляйте только, кто погиб, — не причину.</li>
  <li>Способности «раз за игру» тратятся, даже если игрок был пьян или отравлен.</li></ul>
  <div class="box"><b>Пьян / отравлен:</b> будите как обычно, давайте любую информацию — лучше ложную, но правдоподобную. Действия не имеют эффекта, но игрок не должен этого заметить.<br><b>Вортокс:</b> вся информация Горожан — ложная.</div>
  <h4>«Считается»</h4>
  <p>Шпион может считаться добрым / Горожанином / Изгоем, Затворник — злым / Приспешником / Демоном. Решайте каждый раз заново, как интереснее для игры.</p>
  <h4>День</h4>
  <ul><li>Объявите ночные смерти (но не причину).</li><li>Для казни нужно ≥ половины живых (вверх) и больше, чем у предыдущего кандидата. Ничья — никто.</li>
  <li>Следите за голосами мёртвых (один на игру), Дворецким, Чиновником (×3), Вором (−1).</li>
  <li>Девственница: первая номинация Горожанином → номинатор казнён сразу.</li></ul>
  <h4>Проверка победы — после каждой смерти</h4>
  <ul><li>Демон мёртв → <b>добрые</b> победили… если не: Блудница (было 5+ живых) стала Демоном; Черт передал роль Приспешнику; Зомбул «умер» впервые; Кукловод — ещё день.</li>
  <li>Живых двое (без Странников) и Демон жив → <b>злые</b>.</li>
  <li>Два условия одновременно, а правила не дают приоритета → <b>добро</b>.</li>
  <li>Казнён Святой → добрые проиграли. Казнён добрый близнец → злые. День без казни с Вортоксом → злые. Живы трое, Мэр, нет казни → добрые. Растяпа указал на злого → добрые проиграли.</li></ul>
  <h4>Сглазы</h4>
  ${(() => { const js = jinxesAmong(S.pool); return js.length ? `<p>Особые правила для пар персонажей, которые плохо работают вместе. В текущем наборе (${js.length}):</p><ul>${js.slice(0, 9).map(j => `<li><b>${esc(ROLE[j.a].ru)} + ${esc(ROLE[j.b].ru)}:</b> ${esc(j.t)}</li>`).join('')}</ul>${js.length > 9 ? `<p>…и ещё ${js.length - 9} — см. лист сценария и карточки персонажей.</p>` : ''}` : `<p>Особые правила для пар персонажей, которые плохо работают вместе. В текущем наборе таких пар нет; всего в приложении ${JINXES.length} сглазов — они видны в карточках персонажей и на листах сценариев.</p>`; })()}
  <h4>Как вести игру</h4>
  <ul><li>Цель — интересная игра для обеих команд до самого конца. Если добрым слишком легко — давайте менее ясную информацию; если тяжело — точнее.</li>
  <li>Говорите ночью тихо и одинаково со всеми, чтобы по времени нельзя было вычислить роли.</li>
  <li>Пропустили пробуждение — вернитесь к нему, если это ещё честно; не придумывайте результат задним числом.</li></ul>
  <div class="box"><b>Это приложение</b> не проверяет правила за вас: оно напоминает, кого будить, кто пьян/отравлен, кто защищён, и считает голоса. Последнее слово — за Рассказчиком.</div>
  `)}</div></div>`;
}
function kindsSheet() {
  const groups = [['tb', 'Trouble Brewing'], ['bmr', 'Bad Moon Rising'], ['snv', 'Sects & Violets'], ['exp', 'Экспериментальные роли'], ['tf', 'Temple Fair'], ['sic', 'The Storm Is Coming'], ['trav', 'Странники'], ['fab', 'Сказочники'], ['lor', 'Летописцы']];
  const name = r => `<span class="${TEAMS[r.team].side === 'evil' ? 'mi' : TEAMS[r.team].side === 'good' ? 'tf' : ''}">${esc(r.ru)}</span>`;
  const secs = KIND_ORDER.map(k => {
    const lines = groups.map(([ed, title]) => {
      const rs = ROLES.filter(r => r.ed === ed && r.kinds.includes(k)); if (!rs.length) return '';
      return `<div class="kl"><i>${title}:</i> ${rs.map(name).join(', ')}</div>`;
    }).join('');
    return `<h4><span class="kbig">${KINDS[k].ic}</span> ${esc(KINDS[k].long)}</h4>${lines}`;
  }).join('');
  return `<div class="sheet fixed" style="font-size:9.7pt">
    <div class="sh-head"><div><div class="sh-title">Когда действуют персонажи</div><div class="sh-sub">справочник по типам способностей · <span class="tf">красные</span> — добрые, <b>чёрные</b> — злые</div>
    <div class="sh-note">Один персонаж может входить в несколько групп. «Каждую ночь*» — со второй ночи. Мёртвые персонажи теряют способность, кроме тех, что срабатывают при смерти.</div></div></div>
    <div class="cols2">${wrapSecs(secs)}</div>
    <div class="box" style="margin-top:3mm"><b>Как читать:</b> ① — узнаёт информацию один раз в начале; ☾ — будите каждую ночь; ☾* — со второй ночи; 1× — может сработать один раз за игру (часто ночью, по желанию); ☀ — действует днём, публично или у Рассказчика; ☠ — срабатывает при смерти; ⚡ — при особом событии; ◆ — действует постоянно, ничего делать не нужно; ⚙ — меняет подготовку; ? — игрок решает сам, использовать ли; ≈ — игрок не знает правду о себе.</div>
  </div>`;
}

// ===================== ЗАМЕТКИ: ПРИМЕР И ОТЧЁТ =====================
function roleCodes(ids) {
  const used = new Set(), map = {};
  const norm = t => t.toUpperCase().replace(/Ё/g, 'Е').replace(/[^А-ЯA-Z\s-]/g, '');
  for (const id of ids) {
    const w = norm(ROLE[id].ru).split(/[\s-]+/).filter(Boolean);
    const s = w.join('');
    const cands = [];
    if (w.length > 1) { cands.push(w.map(x => x[0]).join('').slice(0, 3)); cands.push(w[0].slice(0, 2) + w[1][0]); cands.push(w[0][0] + w[1].slice(0, 2)); }
    cands.push(s.slice(0, 3));
    for (const ch of s.slice(2).replace(/[АЕИОУЫЭЮЯЬЪ]/g, '')) cands.push(s.slice(0, 2) + ch);
    for (const ch of s.slice(1).replace(/[АЕИОУЫЭЮЯЬЪ]/g, '')) cands.push(s[0] + ch);
    cands.push(s.slice(0, 4));
    const code = cands.find(c => c.length >= 2 && !used.has(c)) || (s.slice(0, 3) + used.size);
    used.add(code); map[id] = code;
  }
  return map;
}
function notesSetSet() {
  const sc = SCRIPTS.find(z => z.id === S.scriptId);
  const ids = S.pool.slice().sort((a, b) => ROLES.indexOf(ROLE[a]) - ROLES.indexOf(ROLE[b]));
  return { title: sc ? sc.en : (ids.length ? 'свой набор' : ''), ids };
}

// Пример заметок на чистом листе и отчёта по игре (по руководствам кчб.рф: журнал информации,
// версии расклада, номинации, разбор после партии). Не для печати — для просмотра в приложении.
// Пример партии: Trouble Brewing, 8 игроков. 1 Прачка, 2 Эмпат, 3 Отравитель (блеф Повар), 4 Монах,
// 5 Святой, 6 Черт (блеф Солдат), 7 Гадалка, 8 Гробовщик.
function ngCircle() {
  const seats = [
    ['1', 'Аня ПРА', ''], ['2', 'Борис ЭМП', '☠н2 ⊘'], ['3', 'Вика ПОВ?', '⚖д1 =ОТР'], ['4', 'Даша МОН', ''],
    ['5', 'Егор СВЯ', ''], ['6', 'Гоша СОЛ?', '⚖д2 =ДЕМ'], ['7', 'я ГАД', ''], ['8', 'Илья ГРО', ''],
  ];
  const W = 380, H = 200, cx = 190, cy = 100, rx = 100, ry = 62;
  let g = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#b9ae9a" stroke-width="1.2" stroke-dasharray="4 3"/>`;
  g += `<text x="${cx}" y="${cy - 4}" font-size="11" text-anchor="middle" fill="#6b6458">TB · 8 · Г5 И1 П1 Д1</text><text x="${cx}" y="${cy + 11}" font-size="11" text-anchor="middle" fill="#6b6458">порог: 8→4 · 7→4 · 6→3</text>`;
  seats.forEach(([n, lab, mark], i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / seats.length, c = Math.cos(a), s = Math.sin(a);
    const x = cx + rx * c, y = cy + ry * s;
    const anc = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
    const tx = x + (anc === 'start' ? 13 : anc === 'end' ? -13 : 0);
    const ty = anc === 'middle' ? (s < 0 ? y - 3 : y + 21) : y + 1;
    g += `<circle cx="${x}" cy="${y}" r="9" fill="#1b1b1b"/><text x="${x}" y="${y + 4}" font-size="11" font-weight="700" text-anchor="middle" fill="#fff">${n}</text>`;
    g += `<text x="${tx}" y="${anc === 'middle' && s < 0 ? ty - 12 : ty}" font-size="12" font-weight="700" text-anchor="${anc}" fill="#1b1b1b">${lab}</text>`;
    if (mark) g += `<text x="${tx}" y="${anc === 'middle' && s < 0 ? ty : ty + 13}" font-size="11" text-anchor="${anc}" fill="#8a1a1a">${mark}</text>`;
  });
  return `<svg class="ng-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="ui-monospace,Consolas,monospace">${g}</svg>`;
}
function notesGuide() {
  const set = notesSetSet(); const codes = roleCodes(set.ids);
  const k = x => `<i class="ng-k">${x}</i>`;
  const L = (t, line, dec) => `<div class="ng-l"><b>${t}</b><div><div>${line}</div>${dec ? `<div class="ng-d">${dec}</div>` : ''}</div></div>`;
  const sym = [
    ['н1 · д2', 'ночь 1 · день 2 — в начале строки'],
    [`${k('Ф')}`, 'публичный факт: смерть, казнь, голоса'],
    [`${k('З')}`, 'заявление: кем назвался игрок'],
    [`${k('Р')}`, 'результат способности: «ночь · цель → итог»'],
    [`${k('В')}`, 'ваш вывод — всегда отдельно от фактов'],
    ['7 ГАД', 'игрок №7, код роли (Гадалка)'],
    ['4/7 · 3+6', '4 или 7 · 3 и 6'],
    ['= ≠ →', 'это · не · выбрал / узнал / номинировал'],
    ['✋1,2,4 =5/4', 'кто голосовал · голосов / порог'],
    ['○ · ⊘', 'последний голос мёртвого · уже потрачен'],
    ['☠ · ⚖', 'умер ночью · казнён'],
    ['✓ ✗ ?', 'подтвердилось · опровергнуто или ложь · сомневаюсь'],
    ['(д) (з)', 'добрый · злой'],
    ['отр · пья', 'отравлен · пьян'],
    ['опора В С Н', 'насколько верить сведениям: высокая / средняя / низкая'],
  ];
  const player = `
    <div class="ng-paper">
      <div class="ng-top">TB · 8 · Г5 И1 П1 Д1 · я 7 ГАД (д)</div>
      ${ngCircle()}
      ${L('н1', `${k('Р')} я: 3+6 → да`, 'я, Гадалка, проверил 3 и 6 — среди них Демон (или ложный Демон)')}
      ${L('д1', `${k('З')} 1 ПРА · 2 ЭМП · 3 ПОВ · 4 МОН · 5 СВЯ · 6 СОЛ · 8 ГРО`, 'кто кем назвался — то же подписано на круге')}
      ${L('', `${k('Р')} 1 ПРА н1: 4/7=МОН · 2 ЭМП н1: 1/3 → 0 · 3 ПОВ н1: 0`, 'Прачка: 4 или 7 — Монах; Эмпат: соседи 1 и 3, злых 0; Повар: злых пар 0')}
      ${L('', `${k('В')} 2 «0» ≠ мои 3+6 → Демон 6? или 2 отр · опора 2: С`, 'если 3 добрый, то Демон — 6; либо Эмпат отравлен и ошибся')}
      ${L('', `${k('Ф')} 7→3 ✋1,2,4,7,8 =5/4 · 3→7 ✋3,6 =2/4 · ⚖3`, 'я номинировал 3: пять голосов при пороге 4; 3 номинировал меня: два голоса; казнён 3')}
      ${L('', 'прогноз: 3 злой → ГРО утром назовёт его роль', 'что должно случиться, если версия верна — утром сверить')}
      ${L('н2', `${k('Р')} я: 6+8 → да · ${k('Ф')} ☠2`, 'вторая проверка снова дала «да»; ночью умер Борис (2)')}
      ${L('д2', `${k('Р')} 8 ГРО н2: 3=ОТР ✓ → «0» ЭМП — отравление`, 'Гробовщик: казнённый 3 — Отравитель, прогноз сбылся; «0» Эмпата объяснился')}
      ${L('', `${k('В')} 6 в обеих проверках → 6=ДЕМ, блеф СОЛ · опора В`, '6 — общий игрок двух проверок, его Солдат — блеф')}
      ${L('', `${k('Ф')} 7→6 ✋1,4,5,7,8,○2 =6/3 · ⚖6 → победа добра`, '6 голосов при пороге 3 (живых 6), ○2 — Борис потратил последний голос (на круге ⊘); Демон казнён')}
    </div>
    <div class="ng-tips"><b>Правила быстрой записи</b>
      <span>одна строка — одно событие, в начале н1 / д1</span>
      <span>результат — сразу с ночью и целью: «2 ЭМП н1: 1/3 → 0», а не «2 — Эмпат»</span>
      <span>факты, заявления и выводы — разными метками, вывод всегда ${k('В')}</span>
      <span>старое не стирать: зачеркнуть и дописать с днём — «д2: теперь БИБ»</span>
      <span>перед ночью — прогноз одной строкой, утром сверить, не подгоняя</span>
      <span>к финалу — по строке на кандидата: «6: за — 2 проверки, против — ?, допущений 0»</span></div>`;
  const st = `
    <div class="ng-paper">
      <div class="ng-top">TB · 8 · Г5 И1 П1 Д1 · блефы СОЛ МЭР ДЕВ · ложный Демон ГАД: 5</div>
      ${L('места', '1 ПРА · 2 ЭМП · 3 ОТР · 4 МОН · 5 СВЯ · 6 ЧЕР · 7 ГАД · 8 ГРО', 'кто за каким местом сидит на самом деле')}
      ${L('н1', 'зло знакомо ✓ · 6 ← блефы ✓', 'Приспешник и Демон узнали друг друга, Демон получил 3 блефа')}
      ${L('', '3 ОТР → 2 (отр н1–д1)', 'Отравитель №3 отравил Эмпата до следующей ночи')}
      ${L('', '1 ПРА: 4/7=МОН ✓', 'Прачке показал: 4 или 7 — Монах (правда)')}
      ${L('', '2 ЭМП отр: 0 ✗ (правда 1)', 'отравленный Эмпат получил ложный «0»; ✗ — для разбора')}
      ${L('', '7 ГАД 3+6 → да ✓', 'Гадалка проверила 3 и 6 — «да», среди них Демон')}
      ${L('д1', '7→3 ✋1,2,4,7,8 =5/4 · 3→7 ✋3,6 =2 · ⚖3 ОТР', 'две номинации, казнён Отравитель — отравление с Эмпата снято')}
      ${L('н2', '4 МОН → 7 · 6 ЧЕР → 2 ☠2 · 7 ГАД 6+8 → да ✓ · 8 ГРО: 3=ОТР ✓', 'Монах защитил 7, Черт убил 2; Гадалка — «да»; Гробовщик узнал роль казнённого')}
      ${L('д2', '☠2 объявлен · 7→6 ✋1,4,5,7,8,○2 =6/3 · ⚖6 ЧЕР → победа добра', 'на рассвете объявил смерть 2; Демон казнён; ○2 — Борис потратил последний голос')}
    </div>
    <div class="ng-tips"><b>Что держать на листе Рассказчика</b>
      <span>шапка: состав по таблице и после изменений подготовки, 3 блефа, напоминания (ложный Демон, близнецы…)</span>
      <span>ночью: кто → кого, что показал и ✓ / ✗ — ложь отмечать сразу, с правдой в скобках</span>
      <span>состояние — в момент пробуждения: «2 ЭМП отр: …»</span>
      <span>днём: номинации с голосами и порогом, кто потратил ○</span>
      <span>исправления — отдельной строкой: «н2 пропустил МОН → разбудил до ЧЕР»</span></div>`;
  const report = `
    <p class="muted" style="margin:4px 0 8px">Собирается из заметок за 5 минут. Сначала — что знали игроки, потом — гримуар; не «кто сыграл плохо», а «что было известно в момент решения».</p>
    <div class="ng-tpl"><b>Шаблон — 6 строк (+ очки, если ведёте рейтинг)</b>
      <span>1. дата · сценарий · игроков · кто победил и в какой день</span>
      <span>2. состав: № имя роль (блеф)</span>
      <span>3. ход: строка на сутки — смерти, казни, голоса / порог</span>
      <span>4. поворотные моменты (2–3): что знали игроки → что было в гримуаре</span>
      <span>5. ложь и решения Рассказчика (✗) по хронологии, исправления</span>
      <span>6. один приём на следующую игру</span>
      <span>7. очки: победа команды + личные баллы (см. «Рейтинг»)</span></div>
    <div class="ng-paper ng-rep">
      <div><b>1.</b> 28.10 · TB · 8 игроков · добро победило в д2</div>
      <div><b>2.</b> 1 Аня ПРА · 2 Борис ЭМП · 3 Вика ОТР (ПОВ) · 4 Даша МОН · 5 Егор СВЯ · 6 Гоша ЧЕР (СОЛ) · 7 Женя ГАД · 8 Илья ГРО</div>
      <div><b>3.</b> н1 — · д1 ⚖3 (5/4) · н2 ☠2 · д2 ⚖6 (6/3) — Демон мёртв</div>
      <div><b>4.</b> д1: «0» Эмпата спорил с «да» Гадалки → казнили 3 как проверку · д2: ГРО подтвердил ОТР, две проверки ГАД сошлись на 6</div>
      <div><b>5.</b> н1 ЭМП отр → «0» ✗ (правда 1) · исправлений не было</div>
      <div><b>6.</b> записывать результат с ночью и целью сразу — так «0» Эмпата легко сверился с ГРО</div>
      <div><b>7.</b> добро +2 · 7 Женя +1 +1 (лучший игрок) · 8 Илья +0,5 · 3 Вика +0,5</div>
    </div>
    <p class="muted" style="margin:8px 0 0">Игроку хватает строк 1, 4 и 6 — свой итог для разбора.</p>`;
  const codeList = set.ids.length ? `<div class="ng-codes">${set.ids.map(id => `<span><b>${codes[id]}</b> ${esc(ROLE[id].ru)}</span>`).join('')}</div>` : '';
  return `<div class="card ng"><h2>📝 Заметки и отчёт по игре</h2>
    <p class="muted">Пример, как быстро вести записи на чистом листе и потом собрать короткий отчёт. Пишите номерами мест и трёхбуквенными кодами ролей. Пример — партия Trouble Brewing на 8 игроков.</p>
    <details open><summary><b>Как разметить чистый лист</b></summary><ol class="ng-ol">
      <li>Вверху — шапка одной строкой: сценарий · игроков · состав · ваше место и роль. <code>TB · 8 · Г5 И1 П1 Д1 · я 7 ГАД</code></li>
      <li>Круг стола: номера мест как сидят, у номера — имя и заявленная роль кодом. Здесь же ☠, ⚖ и ○ — весь стол виден одним взглядом.</li>
      <li>Ниже — журнал: одна строка на событие, в начале н1 / д1.</li>
      <li>В конце — короткий отчёт (раздел «Отчёт по игре»).</li></ol></details>
    <details><summary><b>Обозначения</b></summary><div class="ng-sym">${sym.map(([a, b]) => `<code>${a}</code><span>${b}</span>`).join('')}</div>
      <p class="muted" style="margin:6px 0 0">Порог плахи — половина живых с округлением вверх: 8→4, 7→4, 6→3, 5→3, 4→2.</p></details>
    <details><summary><b>Пример: заметки игрока</b> <span class="muted">(игрок 7, Гадалка)</span></summary>${player}</details>
    <details><summary><b>Пример: заметки Рассказчика</b></summary>${st}</details>
    <details><summary><b>Отчёт по игре</b></summary>${report}</details>
    ${codeList ? `<details><summary><b>Коды ролей</b> <span class="muted">${esc(set.title)}</span></summary>${codeList}</details>` : ''}
  </div>`;
}

// Памятка по рейтингу: победа команды + личные баллы от Рассказчика (+ по желанию голосование
// «лучший игрок»), без штрафов, злым за победу больше — их меньше.
function ratingGuide() {
  const row = (pts, t, d) => `<div class="rg-r"><b class="rg-p">${pts}</b><div>${t}${d ? `<div class="ng-d rg-d">${d}</div>` : ''}</div></div>`;
  return `<div class="card ng rg"><h2>🏆 Рейтинг: очки за партию</h2>
    <p class="muted">Памятка для серии игр. Очки игрока = победа его команды + личные баллы от Рассказчика. Штрафов нет: за нарушения — устное предупреждение.</p>
    <details open><summary><b>Очки за победу</b></summary>
      <div class="rg-win"><div class="rg-w good"><b>+2</b><span>каждому доброму</span></div><div class="rg-w evil"><b>+3</b><span>каждому злому</span></div><div class="rg-w"><b>0</b><span>проигравшим</span></div></div>
      <ul class="tight rg-ul">
        <li>Очки получают все игроки команды — и живые, и мёртвые.</li>
        <li>Злым больше, потому что их меньше и они играют против большинства.</li>
        <li>Команда — по мировоззрению в конце партии: если оно сменилось за игру, очки по новой команде.</li>
        <li>Странники — по своему мировоззрению, даже если их изгнали.</li></ul></details>
    <details open><summary><b>Личные баллы от Рассказчика</b></summary>
      <div class="ng-tips"><b>Как выдавать</b>
        <span>шаг +0,5; одному игроку — не больше +1,5 за партию</span>
        <span>обычно 2–4 балла на всю партию, можно и проигравшим</span>
        <span>оценивать решение по тому, что игрок знал в тот момент, а не по исходу</span>
        <span>каждый балл — одной фразой на разборе: за что именно</span></div>
      <div class="rg-h">Добро</div>
      ${row('+1', 'нашёл Демона', 'первым назвал его по сведениям и довёл до казни')}
      ${row('+1', 'верная версия расклада', 'объяснил столу, кто Демон и Приспешники, и стол пошёл за ним')}
      ${row('+0,5', 'вовремя раскрыл точную информацию', 'с ночью и целью — так, что её смогли сверить')}
      ${row('+0,5', 'рискнул ради команды', 'принял удар на себя, взял на себя проверку, раскрылся как приманка')}
      ${row('+0,5', 'решающий последний голос', 'без этого голоса казни бы не было')}
      <div class="rg-h">Зло</div>
      ${row('+1', 'Демон выжил до победы', 'был под подозрением, но не попал на плаху')}
      ${row('+1', 'блеф увёл казнь на доброго', 'стол поверил истории и казнил не того')}
      ${row('+0,5', 'Приспешник прикрыл Демона', 'принял подозрение или казнь, и история Демона стала крепче')}
      ${row('+0,5', 'ночной выбор сломал версию добра', 'убийство или отравление, после которого город пошёл по ложному следу')}
      <div class="rg-h">Любой команде</div>
      ${row('+1', 'лучший ход партии', 'одно решение, о котором говорят после игры')}
    </details>
    <details><summary><b>Лучший игрок — голосование</b> <span class="muted">(по желанию Рассказчика)</span></summary>
      <ol class="ng-ol">
        <li>После раскрытия гримуара каждый игрок — живой и мёртвый — называет одного другого игрока. Рассказчик не голосует.</li>
        <li>Больше всех голосов — <b>+1</b>; ничья — по <b>+0,5</b> каждому из лидеров.</li>
        <li>Голосование идёт сверх лимита +1,5 от Рассказчика.</li></ol></details>
    <details><summary><b>Таблица сезона</b></summary>
      <div class="ng-paper rg-tab"><div class="rg-tr rg-th"><span>игрок</span><span>игр</span><span>побед д / з</span><span>очки</span><span>в среднем</span></div>
        <div class="rg-tr"><span>Женя</span><span>6</span><span>3 / 1</span><span>15</span><span>2,5</span></div>
        <div class="rg-tr"><span>Илья</span><span>5</span><span>2 / 1</span><span>9,5</span><span>1,9</span></div></div>
      <ul class="tight rg-ul">
        <li>Место — по сумме очков; если число игр сильно разное — по среднему за игру (очки ÷ игры) при минимуме 5 игр.</li>
        <li>При равенстве выше тот, у кого больше побед, затем — больше личных баллов.</li></ul></details>
    <details><summary><b>Пример: партия из «Заметок»</b></summary>
      <div class="ng-paper ng-rep">
        <div>Добро победило в д2 → 1 Аня, 2 Борис, 4 Даша, 5 Егор, 7 Женя, 8 Илья — по <b>+2</b></div>
        <div>7 Женя <b>+1</b> — нашла Демона: две проверки сошлись на 6, номинировала его</div>
        <div>8 Илья <b>+0,5</b> — сразу раскрыл роль казнённого: 3 = ОТР</div>
        <div>3 Вика <b>+0,5</b> — отравила Эмпата, его «0» на день запутал стол</div>
        <div>лучший игрок (голосование): 7 Женя <b>+1</b></div>
        <div><b>Итог:</b> Женя 4 · Илья 2,5 · Аня, Борис, Даша, Егор 2 · Вика 0,5 · Гоша 0</div>
      </div></details>
  </div>`;
}

// Лист готовых составов сценария на 5–8 игроков: кто точно в игре, сглазы и как их учитывать
function presetSheet(sc) {
  const N = [5, 6, 7, 8];
  const cell = (ps, t) => ps.roles.filter(id => teamOf(id) === t).map(id => esc(ROLE[id].ru)).join(', ') || '—';
  const jkey = j => j.a + '+' + j.b;
  const where = {};
  sc.presets.forEach((g, gi) => N.forEach(n => jinxesAmong(g.by[n].roles).forEach(j => { const w = (where[jkey(j)] = where[jkey(j)] || {}); (w[gi + 1] = w[gi + 1] || []).push(n); })));
  const whereTxt = k => Object.entries(where[k]).map(([gi, ns]) => `партия ${gi}: ${ns.join(', ')} игр.`).join('; ');
  const names = g => [...new Set(N.map(n => g.by[n].name))].map(x => `«${esc(x)}»`).join(' / ');
  const game = (g, gi) => {
    const rows = N.map(n => { const ps = g.by[n]; return `<tr><td class="c">${n}</td><td class="de">${cell(ps, 'demon')}</td><td class="mi">${cell(ps, 'minion')}${ps.marionetteFake ? `<small> (как ${esc(ROLE[ps.marionetteFake].ru)})</small>` : ''}</td><td class="os">${cell(ps, 'outsider')}</td><td>${cell(ps, 'townsfolk')}</td><td>${ps.bluffs ? esc(ps.bluffs.map(id => ROLE[id].ru).join(', ')) : '<small>нет (меньше 7 игроков)</small>'}</td></tr>`; }).join('');
    const jx = JINXES.filter(j => N.some(n => jinxesAmong(g.by[n].roles).includes(j)));
    return `<h4>${esc(g.name)} — ${names(g)}</h4>
      <table class="ps-t"><thead><tr><th style="width:5mm">N</th><th style="width:17mm">Демон</th><th style="width:22mm">Приспешник</th><th style="width:25mm">Изгои</th><th>Горожане</th><th style="width:40mm">Блефы Демона</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="ps-j">🧞 <b>Сглазы:</b> ${jx.length ? jx.map(j => `<b>${esc(ROLE[j.a].ru)} + ${esc(ROLE[j.b].ru)}</b> (${N.filter(n => jinxesAmong(g.by[n].roles).includes(j)).join(', ')} игр.)`).join('; ') + ' — как учитывать, см. внизу' : 'нет'}</div>
      <div class="ps-n">${g.notes.map(([id, t]) => `<div><b>${esc(ROLE[id].ru)}</b> — ${esc(t)}</div>`).join('')}</div>`;
  };
  const all = JINXES.filter(j => sc.roles.includes(j.a) && sc.roles.includes(j.b)).sort((a, b) => !!where[jkey(b)] - !!where[jkey(a)]);
  return `<div class="sheet fixed ps" style="font-size:9pt">
    <div class="sh-head"><div><div class="sh-title" style="font-size:19pt">${esc(sc.ru)}: составы на 5–8</div><div class="sh-sub">${esc(sc.en)} · точно кто в игре в каждой из трёх партий</div>
      <div class="sh-note">При 5–6 игроках «Информацию Приспешников» и «Информацию Демона» пропускают: злые не знают друг друга, блефов нет. Джинн в центре стола — сглазы действуют.</div></div></div>
    ${sc.presets.map(game).join('')}
    <h4>Все сглазы сценария и как их учитывать</h4>
    <div class="ps-n">${all.map(j => `<div>🧞 <b>${esc(ROLE[j.a].ru)} + ${esc(ROLE[j.b].ru)}</b> — ${esc((sc.jinxHow || {})[jkey(j)] || j.t)} <small>${where[jkey(j)] ? '(' + whereTxt(jkey(j)) + ')' : '(в этих составах нет — важно, если меняете мешок)'}</small></div>`).join('')}</div>
  </div>`;
}

function sheetList() {
  return [
    { id: 'rules', title: 'Правила для игроков', html: rulesSheet },
    { id: 'st', title: 'Памятка Рассказчика', html: stSheet },
    ...SCRIPTS.filter(sc => sc.presets).map(sc => ({ id: sc.id + '_sets', title: `${sc.ru}: составы на 5–8 игроков`, html: () => presetSheet(sc) })),
    ...SCRIPTS.map(sc => ({ id: sc.id, title: `${sc.en} — ${sc.ru}`, html: () => scriptSheet(sc), group: sc.base ? 'base' : 'custom' })),
    { id: 'trav', title: 'Странники', html: travSheet },
    { id: 'fablor', title: 'Сказочники и Летописцы', html: fabLorSheet },
    { id: 'kinds', title: 'Когда действуют персонажи (справочник по типам)', html: kindsSheet },
    { id: 'custom', title: `Ваш набор (${S.pool.length} персонажей)`, html: customSheet },
    { id: 'night', title: 'Порядок ночи для Рассказчика (по набору)', html: nightOrderSheet },
  ];
}
