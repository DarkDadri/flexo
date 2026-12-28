'use strict';

/* Flexo guarda la hora de cada pulsación: una enciende (empiezas a estudiar) y la siguiente apaga.
   Cada par de pulsaciones es una sesión. Las horas no se pueden cambiar a mano. */
const KEY = 'flexo.v1';
const M = 60e3, H = 60 * M;
const DAY_START = 4;   // el día empieza a las 04:00

/* sessions: [{ s, e }] en ms · open: hora de la pulsación que encendió, o null */
let st = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.sessions)) return { sessions: d.sessions.map(x => ({ s: x.s, e: x.e })), open: d.open ?? null };
  } catch {}
  return { sessions: [], open: null };
}
function save() {
  st.sessions.sort((a, b) => a.s - b.s);
  localStorage.setItem(KEY, JSON.stringify(st));
}

/* ---------- Tiempo ---------- */
const pad = n => String(n).padStart(2, '0');
function dayKey(ts) {
  const d = new Date(ts);
  if (d.getHours() < DAY_START) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function keyDate(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); }
function dayBounds(key) {
  const d = keyDate(key);
  return [new Date(d.getFullYear(), d.getMonth(), d.getDate(), DAY_START).getTime(),
          new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, DAY_START).getTime()];
}
function addDays(key, n) { const d = keyDate(key); d.setDate(d.getDate() + n); d.setHours(12); return dayKey(d.getTime()); }
const weekday = key => (keyDate(key).getDay() + 6) % 7; // 0 = lunes

function fmtDur(ms) {
  const t = Math.floor(ms / M), h = Math.floor(t / 60), m = t % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  if (m) return `${m} min`;
  return ms >= 1000 ? `${Math.floor(ms / 1000)} s` : '0 min';
}
const fmtShort = ms => fmtDur(ms).replace(' h', 'h').replace(' min', 'm').replace(' s', 's');
function fmtClock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}
const fmtTime = ts => { const d = new Date(ts); return `${d.getHours()}:${pad(d.getMinutes())}`; };
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function all(now) {
  const list = st.sessions.slice();
  if (st.open) list.push({ s: st.open, e: now, live: true });
  return list;
}
const overlap = (x, a, b) => Math.max(0, Math.min(x.e, b) - Math.max(x.s, a));
function dayTotal(key, now) {
  const [a, b] = dayBounds(key);
  return all(now).reduce((t, x) => t + overlap(x, a, b), 0);
}

/* ---------- Botón ---------- */
const $ = id => document.getElementById(id);
const body = document.body;

$('switch').addEventListener('click', () => {
  const now = Date.now();
  if (st.open) {
    st.sessions.push({ s: st.open, e: now });
    st.open = null;
  } else {
    st.open = now;
  }
  save();
  navigator.vibrate?.(20);
  render();
});

/* ---------- Pantalla principal ---------- */
function render() {
  const now = Date.now();
  const on = !!st.open;
  body.classList.toggle('on', on);
  $('switch').setAttribute('aria-pressed', on);
  $('switchLabel').textContent = on ? 'Descansar' : 'Estudiar';
  $('todayTotal').textContent = fmtDur(dayTotal(dayKey(now), now));

  if (on) {
    const clock = fmtClock(now - st.open);
    $('status').innerHTML = `Estudiando desde las ${fmtTime(st.open)} · <b>${clock}</b>`;
    document.title = `● ${clock} · Flexo`;
  } else {
    const last = st.sessions[st.sessions.length - 1];
    $('status').innerHTML = last && dayKey(last.e) === dayKey(now)
      ? `Descansando desde las <b>${fmtTime(last.e)}</b>`
      : 'Pulsa para empezar a estudiar';
    document.title = 'Flexo';
  }
  if (sheetOpen) renderStats(now);
}

/* ---------- Estadísticas ---------- */
let sheetOpen = false, tab = 'day', viewDay = dayKey(Date.now());

function openSheet() {
  sheetOpen = true; viewDay = dayKey(Date.now());
  $('sheet').classList.add('open');
  $('sheet').removeAttribute('inert'); $('sheet').setAttribute('aria-hidden', 'false');
  history.pushState({ sheet: 1 }, '');
  renderStats(Date.now());
}
function closeSheet(fromHistory) {
  if (!sheetOpen) return;
  sheetOpen = false;
  $('sheet').classList.remove('open');
  $('sheet').setAttribute('inert', ''); $('sheet').setAttribute('aria-hidden', 'true');
  if (!fromHistory && history.state?.sheet) history.back();
}
$('openStats').addEventListener('click', openSheet);
$('closeStats').addEventListener('click', () => closeSheet());
window.addEventListener('popstate', () => closeSheet(true)); // botón «atrás» del móvil
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen && !document.querySelector('dialog[open]')) closeSheet(); });

function setTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.panel').forEach(p => (p.hidden = p.dataset.panel !== t));
  $('sheet').scrollTop = 0;
  renderStats(Date.now());
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

function renderStats(now) {
  if (tab === 'day') renderDay(now);
  else if (tab === 'week') renderWeek(now);
  else renderHabits(now);
}
const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;

function dayLabel(key, now) {
  const today = dayKey(now);
  if (key === today) return 'Hoy';
  if (key === addDays(today, -1)) return 'Ayer';
  const d = keyDate(key);
  return `${DAYS[weekday(key)]} ${d.getDate()}/${d.getMonth() + 1}`;
}

/* Día: línea de 24 h y lista de sesiones (solo lectura) */
function renderDay(now) {
  const today = dayKey(now);
  const [a, b] = dayBounds(viewDay);
  const list = all(now).filter(x => overlap(x, a, b) > 0);
  const total = dayTotal(viewDay, now);
  $('dayName').textContent = dayLabel(viewDay, now);
  $('dayTotal').textContent = fmtDur(total);
  $('daySub').textContent = list.length
    ? `Encendiste el flexo ${list.length === 1 ? '1 vez' : `${list.length} veces`}`
    : (viewDay === today ? 'Aún no has encendido el flexo' : 'No estudiaste este día');
  $('nextDay').disabled = viewDay >= today;

  const span = b - a;
  $('timeline').innerHTML = list.map(x => {
    const l = (Math.max(x.s, a) - a) / span * 100;
    const w = Math.max(0.6, overlap(x, a, b) / span * 100);
    return `<i class="${x.live ? 'live' : ''}" style="left:${l}%;width:${w}%"></i>`;
  }).join('') + (viewDay === today ? `<b class="now" style="left:${(now - a) / span * 100}%"></b>` : '');

  $('sessions').innerHTML = list.slice().reverse().map(x => `
    <li class="${x.live ? 'live' : ''}">
      <div class="when">${fmtTime(x.s)} <span>→</span> ${x.live ? 'ahora' : fmtTime(x.e)}</div>
      <div class="len">${fmtDur(x.e - x.s)}</div>
      ${x.live ? '<div class="why">Estudiando ahora</div>' : ''}
    </li>`).join('');
}
$('prevDay').addEventListener('click', () => { viewDay = addDays(viewDay, -1); renderStats(Date.now()); });
$('nextDay').addEventListener('click', () => { viewDay = addDays(viewDay, 1); renderStats(Date.now()); });

/* Semana */
function renderWeek(now) {
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const totals = days.map(k => dayTotal(k, now));
  const prev = Array.from({ length: 7 }, (_, i) => dayTotal(addDays(today, i - 13), now)).reduce((s, x) => s + x, 0);
  const sum = totals.reduce((s, x) => s + x, 0);
  const max = Math.max(H, ...totals);
  const diff = sum - prev;
  $('weekKpis').innerHTML =
    kpi(fmtShort(sum), 'en 7 días') +
    kpi(fmtShort(sum / 7), 'media al día') +
    kpi((diff >= 0 ? '+' : '−') + fmtShort(Math.abs(diff)), 'que la semana anterior');
  $('bars').innerHTML = days.map((k, i) => `
    <button class="bar ${totals[i] >= M ? 'has' : ''} ${k === today ? 'today' : ''}" data-day="${k}"
      aria-label="${dayLabel(k, now)}: ${fmtDur(totals[i])}">
      <span>${totals[i] >= M ? fmtShort(totals[i]) : ''}</span>
      <i style="height:${(totals[i] / max) * 100}%"></i>
      <span>${k === today ? 'Hoy' : DAYS[weekday(k)].slice(0, 3)}</span>
    </button>`).join('');
}
$('bars').addEventListener('click', e => {
  const b = e.target.closest('.bar');
  if (b) { viewDay = b.dataset.day; setTab('day'); }
});

/* Hábitos */
function renderHabits(now) {
  const today = dayKey(now);
  const from = dayBounds(addDays(today, -27))[0];
  const byHour = new Array(24).fill(0);
  for (const x of all(now)) {
    let t = Math.max(x.s, from);
    while (t < x.e) {
      const d = new Date(t);
      const next = Math.min(x.e, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
      byHour[d.getHours()] += next - t;
      t = next;
    }
  }

  let streak = 0, k = dayTotal(today, now) >= M ? today : addDays(today, -1);
  while (dayTotal(k, now) >= M && streak < 3650) { streak++; k = addDays(k, -1); }
  let studied = 0;
  for (let i = 0; i < 28; i++) if (dayTotal(addDays(today, -i), now) >= M) studied++;
  const best = byHour.indexOf(Math.max(...byHour));

  $('habitKpis').innerHTML =
    kpi(`${streak} ${streak === 1 ? 'día' : 'días'}`, 'seguidos estudiando') +
    kpi(`${studied} de 28`, 'días con estudio') +
    kpi(byHour[best] ? `${best}:00` : '—', 'tu mejor hora');

  const max = Math.max(...byHour, 1);
  $('hours').innerHTML = Array.from({ length: 24 }, (_, i) => (i + DAY_START) % 24).map(h =>
    `<i class="${h === best && byHour[h] ? 'best' : ''}" style="height:${Math.max(2, byHour[h] / max * 100)}%" title="${h}:00 · ${fmtDur(byHour[h])}"></i>`
  ).join('');
}

/* ---------- Arranque ---------- */
window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(render, 1000);
render();

if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js');
}
