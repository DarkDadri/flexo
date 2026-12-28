'use strict';

/* ---------- Reglas ---------- */
const KEY = 'flexo.v1';
const M = 60e3, H = 60 * M;
const DAY_START = 4;        // el día empieza a las 04:00
const MIN_SESSION = M;      // menos de 1 min no se guarda
const AWAY = 10 * M;        // fuera de la app más de esto → se apaga en el momento en que saliste
const CHECK = 50 * M;       // cada 50 min pregunta si sigues
const ANSWER = 5 * M;       // tiempo para responder; si no, se apaga en el momento de la pregunta
const HOLD = 600;           // ms que hay que mantener pulsado el botón
const DIM_AFTER = 30e3;     // reposo de pantalla tras 30 s sin tocar

/* ---------- Datos ----------
   sessions: [{ s, e, why }]  why: 'manual' | 'away' (saliste de la app) | 'idle' (no respondió)
   open: inicio de la sesión en marcha · ack: último «sigo» · asked: cuándo se hizo la pregunta
   hiddenAt: cuándo se salió de la app con la sesión en marcha */
let st = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.sessions)) {
      return { sessions: d.sessions, open: d.open ?? null, ack: d.ack ?? null, asked: d.asked ?? null, hiddenAt: d.hiddenAt ?? null };
    }
  } catch {}
  return { sessions: [], open: null, ack: null, asked: null, hiddenAt: null };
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
  return `${m} min`;
}
const fmtShort = ms => fmtDur(ms).replace(' h', 'h').replace(' min', 'm');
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

/* ---------- Encender y apagar ---------- */
const $ = id => document.getElementById(id);
const body = document.body;

function start(now) {
  st.open = now; st.ack = null; st.asked = null; st.hiddenAt = null;
  save();
  lockScreen();
}
/* Cierra la sesión en `end`. Devuelve lo que se guardó (0 si era demasiado corta). */
function stop(end, why) {
  const len = end - st.open;
  if (len >= MIN_SESSION) st.sessions.push({ s: st.open, e: end, why });
  st.open = null; st.ack = null; st.asked = null; st.hiddenAt = null;
  save();
  unlockScreen();
  if ($('check').open) $('check').close();
  return len >= MIN_SESSION ? len : 0;
}

function toggle() {
  const now = Date.now();
  if (st.open) {
    const len = stop(now, 'manual');
    flash(len ? `+${fmtDur(len)} guardados` : 'Menos de 1 min: no se guarda');
  } else {
    start(now);
    flash('');
  }
  navigator.vibrate?.(20);
  wake();
  render();
}

/* Mantener pulsado para evitar toques sin querer */
const sw = $('switch');
let holdTimer = null;
function holdStart(e) {
  if (holdTimer) return;
  e.preventDefault();
  sw.classList.add('holding');
  holdTimer = setTimeout(() => { holdTimer = null; sw.classList.remove('holding'); toggle(); }, HOLD);
}
function holdEnd() {
  if (!holdTimer) return;
  clearTimeout(holdTimer); holdTimer = null;
  sw.classList.remove('holding');
  flash(st.open ? 'Mantén pulsado para apagar' : 'Mantén pulsado para encender', true);
}
sw.addEventListener('pointerdown', holdStart);
['pointerup', 'pointerleave', 'pointercancel'].forEach(t => sw.addEventListener(t, holdEnd));
sw.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) holdStart(e); });
sw.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') holdEnd(); });
sw.addEventListener('contextmenu', e => e.preventDefault());

let flashTimer;
function flash(text, nudge) {
  $('hint').textContent = text || defaultHint();
  $('hint').classList.toggle('nudge', !!nudge);
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { flashTimer = null; $('hint').textContent = defaultHint(); $('hint').classList.remove('nudge'); }, 3000);
}
const defaultHint = () => st.open ? 'Deja Flexo abierto mientras estudias' : 'Mantén pulsado para encender';

/* ---------- Pantalla encendida y reposo ---------- */
let lock = null;
async function lockScreen() {
  try { if (st.open && 'wakeLock' in navigator && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch {}
}
function unlockScreen() { lock?.release().catch(() => {}); lock = null; }

let lastTouch = Date.now();
function wake() { lastTouch = Date.now(); $('dim').hidden = true; }
document.addEventListener('pointerdown', () => { lastTouch = Date.now(); }, true);
$('dim').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); wake(); });

/* ---------- Vigilancia: salir de la app y «¿sigues?» ---------- */
function onHide() {
  if (st.open && !st.hiddenAt) { st.hiddenAt = Date.now(); save(); }
}
function onShow() {
  const now = Date.now();
  if (st.open && st.hiddenAt) {
    const gone = now - st.hiddenAt;
    if (gone > AWAY) {
      const at = st.hiddenAt, len = stop(at, 'away');
      notice(`Saliste de la app a las ${fmtTime(at)} y no volviste en ${AWAY / M} min. ` +
        (len ? `Se ha contado hasta esa hora: ${fmtDur(len)}.` : 'La sesión duró menos de 1 min y no se guarda.'));
    } else {
      st.hiddenAt = null; save();
    }
  }
  wake();
  lockScreen();
  render();
}
document.addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()));
window.addEventListener('pagehide', onHide);

function watch(now) {
  if (!st.open || st.hiddenAt) return;
  const due = (st.ack || st.open) + CHECK;
  if (!st.asked) {
    if (now < due) return;
    // Si la app estuvo congelada y ya pasó el plazo para responder, se apaga en la hora de la pregunta
    st.asked = now - due > ANSWER ? due : now;
    save();
  }
  if (now - st.asked >= ANSWER) {
    const at = st.asked, len = stop(at, 'idle');
    notice(`A las ${fmtTime(at)} te preguntó si seguías y no respondiste. ` +
      (len ? `Se ha contado hasta esa hora: ${fmtDur(len)}.` : ''));
    return;
  }
  if (!$('check').open) {
    $('checkText').textContent = `Llevas ${fmtDur(now - st.open)} con el flexo encendido. Si no respondes, se apagará y contará hasta las ${fmtTime(st.asked)}.`;
    wake();
    $('check').showModal();
    navigator.vibrate?.([200, 120, 200]);
  }
  const left = ANSWER - (now - st.asked);
  $('countdown').textContent = `${Math.floor(left / M)}:${pad(Math.floor(left / 1000) % 60)}`;
}
$('checkYes').addEventListener('click', () => { st.ack = Date.now(); st.asked = null; save(); $('check').close(); wake(); render(); });
$('checkDone').addEventListener('click', () => {
  const len = stop(Date.now(), 'manual');
  flash(len ? `+${fmtDur(len)} guardados` : '');
  render();
});
$('check').addEventListener('cancel', e => e.preventDefault()); // no se cierra con «atrás»

function notice(text) {
  $('noticeText').textContent = text;
  if (!$('notice').open) $('notice').showModal();
}
$('noticeOk').addEventListener('click', () => $('notice').close());

/* ---------- Pantalla principal ---------- */
function render() {
  const now = Date.now();
  watch(now);
  const on = !!st.open;
  body.classList.toggle('on', on);
  sw.setAttribute('aria-pressed', on);
  $('switchLabel').textContent = on ? 'Descansar' : 'Estudiar';
  $('todayTotal').textContent = fmtDur(dayTotal(dayKey(now), now));
  if (!flashTimer) $('hint').textContent = defaultHint();

  if (on) {
    const clock = fmtClock(now - st.open);
    $('status').innerHTML = `Estudiando desde las ${fmtTime(st.open)} · <b>${clock}</b>`;
    $('dimClock').textContent = clock;
    document.title = `● ${clock} · Flexo`;
    if (now - lastTouch > DIM_AFTER && !sheetOpen && !document.querySelector('dialog[open]')) $('dim').hidden = false;
  } else {
    const last = st.sessions[st.sessions.length - 1];
    $('status').innerHTML = last && dayKey(last.e) === dayKey(now)
      ? `Descansando desde las <b>${fmtTime(last.e)}</b>`
      : 'Flexo apagado';
    document.title = 'Flexo';
    $('dim').hidden = true;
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
  wake();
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

const WHY = {
  away: 'Se apagó solo: saliste de la app',
  idle: 'Se apagó solo: no respondiste',
};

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
      ${x.live ? '<div class="why">Estudiando ahora</div>' : WHY[x.why] ? `<div class="why auto">${WHY[x.why]}</div>` : ''}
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
setInterval(render, 1000);
onShow();

if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js');
}
