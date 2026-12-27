'use strict';

/* ---------- Ajustes ---------- */
const KEY = 'flexo.v1';
const DAY_START = 4;              // el día empieza a las 04:00
const LONG = 4 * 3600e3;          // a las 4 h seguidas pregunta si sigues
const MIN_SESSION = 10e3;         // menos de 10 s se toma como toque sin querer
const H = 3600e3, M = 60e3;

/* ---------- Datos ---------- */
// sessions: [{ s, e }] en ms, ordenadas por s; open: ms de inicio o null; ack: última vez que dijo «sigo»
let st = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.sessions)) return { sessions: d.sessions, open: d.open ?? null, ack: d.ack ?? null };
  } catch {}
  return { sessions: [], open: null, ack: null };
}
function save() {
  st.sessions.sort((a, b) => a.s - b.s);
  localStorage.setItem(KEY, JSON.stringify(st));
}
const snapshot = () => JSON.stringify(st);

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
function fmtClock(ms) {
  const t = Math.floor(ms / 1000);
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}
const fmtShort = ms => fmtDur(ms).replace(' h', 'h').replace(' min', 'm');
const fmtTime = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/* Todas las sesiones, con la abierta cerrada en «ahora» */
function all(now) {
  const list = st.sessions.map((x, i) => ({ ...x, i }));
  if (st.open) list.push({ s: st.open, e: now, live: true });
  return list;
}
function overlap(x, a, b) { return Math.max(0, Math.min(x.e, b) - Math.max(x.s, a)); }
function dayTotal(key, now) {
  const [a, b] = dayBounds(key);
  return all(now).reduce((t, x) => t + overlap(x, a, b), 0);
}

/* ---------- Pantalla principal ---------- */
const $ = id => document.getElementById(id);
const body = document.body;

function render() {
  const now = Date.now();
  const on = !!st.open;
  body.classList.toggle('on', on);
  $('switch').setAttribute('aria-pressed', on);
  $('switchLabel').textContent = on ? 'Descansar' : 'Estudiar';
  $('todayTotal').textContent = fmtDur(dayTotal(dayKey(now), now));

  if (on) {
    $('status').innerHTML = `Sesión <b>${fmtClock(now - st.open)}</b>`;
    document.title = `● ${fmtClock(now - st.open)} · Flexo`;
  } else {
    const last = st.sessions[st.sessions.length - 1];
    $('status').innerHTML = last && dayKey(last.e) === dayKey(now)
      ? `Descansando desde las <b>${fmtTime(last.e)}</b>`
      : 'Flexo apagado';
    document.title = 'Flexo';
  }
  if (sheetOpen) renderStats();
  checkLong(now);
}

function toggle() {
  const now = Date.now();
  const before = snapshot();
  if (st.open) {
    const len = now - st.open;
    if (len >= MIN_SESSION) st.sessions.push({ s: st.open, e: now });
    st.open = null; st.ack = null;
    toast(len >= MIN_SESSION ? `Sesión de ${fmtDur(len)} guardada` : 'Sesión demasiado corta, no se guarda', before);
  } else {
    st.open = now; st.ack = null;
    toast('A estudiar', before);
  }
  save();
  navigator.vibrate?.(15);
  render();
}
$('switch').addEventListener('click', toggle);

/* Deshacer */
let toastTimer, undoState = null;
function toast(text, before) {
  undoState = before;
  $('toastText').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; undoState = null; }, 6000);
}
$('undo').addEventListener('click', () => {
  if (!undoState) return;
  st = JSON.parse(undoState);
  save();
  $('toast').hidden = true; undoState = null;
  render();
});

/* ¿Sigues estudiando? */
function checkLong(now) {
  if (!st.open || $('still').open || $('edit').open) return;
  const since = st.ack || st.open;
  if (now - since < LONG) return;
  $('stillText').textContent = `El flexo lleva encendido desde las ${fmtTime(st.open)} (${fmtDur(now - st.open)}).`;
  $('still').showModal();
}
$('stillYes').addEventListener('click', () => { st.ack = Date.now(); save(); $('still').close(); });
$('stillStop').addEventListener('click', () => {
  // Cierra la sesión en la última vez que confirmó y deja ajustar el final
  const end = Math.min(Date.now(), (st.ack || st.open) + H);
  st.sessions.push({ s: st.open, e: end });
  st.open = null; st.ack = null;
  save();
  $('still').close();
  render();
  openEdit(st.sessions.findIndex(x => x.e === end), 'Ajusta cuándo paraste');
});

/* ---------- Estadísticas ---------- */
let sheetOpen = false, tab = 'day', viewDay = dayKey(Date.now());

function openSheet() {
  sheetOpen = true; viewDay = dayKey(Date.now());
  $('sheet').classList.add('open');
  $('sheet').removeAttribute('inert'); $('sheet').setAttribute('aria-hidden', 'false');
  renderStats();
}
function closeSheet() {
  sheetOpen = false;
  $('sheet').classList.remove('open');
  $('sheet').setAttribute('inert', ''); $('sheet').setAttribute('aria-hidden', 'true');
}
$('openStats').addEventListener('click', openSheet);
$('closeStats').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen && !document.querySelector('dialog[open]')) closeSheet(); });

function setTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.panel').forEach(p => (p.hidden = p.dataset.panel !== t));
  renderStats();
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

function renderStats() {
  const now = Date.now();
  if (tab === 'day') renderDay(now);
  else if (tab === 'week') renderWeek(now);
  else renderRoutine(now);
}

const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;

function dayLabel(key, now) {
  const today = dayKey(now);
  if (key === today) return 'Hoy';
  if (key === addDays(today, -1)) return 'Ayer';
  const d = keyDate(key);
  return `${DAYS[weekday(key)]} ${d.getDate()}/${d.getMonth() + 1}`;
}

/* Día */
function renderDay(now) {
  const today = dayKey(now);
  const [a, b] = dayBounds(viewDay);
  $('dayName').textContent = dayLabel(viewDay, now);
  $('dayTotal').textContent = fmtDur(dayTotal(viewDay, now));
  $('nextDay').disabled = viewDay >= today;
  const list = all(now).filter(x => overlap(x, a, b) > 0);
  $('sessions').innerHTML = list.length
    ? list.map(x => `<li><button ${x.live ? 'class="live"' : `data-i="${x.i}"`}>
        <span>${fmtTime(x.s)} – ${x.live ? 'ahora' : fmtTime(x.e)}</span>
        <span>${fmtDur(x.e - x.s)}</span></button></li>`).join('')
    : '<li class="empty">Sin sesiones este día.</li>';
}
$('prevDay').addEventListener('click', () => { viewDay = addDays(viewDay, -1); renderStats(); });
$('nextDay').addEventListener('click', () => { viewDay = addDays(viewDay, 1); renderStats(); });
$('sessions').addEventListener('click', e => {
  const btn = e.target.closest('button[data-i]');
  if (btn) openEdit(Number(btn.dataset.i));
});
$('addSession').addEventListener('click', () => openEdit(-1));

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
    kpi(fmtShort(sum), 'últimos 7 días') +
    kpi(fmtShort(sum / 7), 'media al día') +
    kpi((diff >= 0 ? '+' : '−') + fmtShort(Math.abs(diff)), 'vs. 7 días antes');
  $('bars').innerHTML = days.map((k, i) => `
    <button class="bar ${totals[i] >= M ? 'has' : ''} ${k === today ? 'today' : ''}" data-day="${k}"
      aria-label="${dayLabel(k, now)}: ${fmtDur(totals[i])}">
      <span>${totals[i] >= M ? fmtShort(totals[i]) : ''}</span>
      <i style="height:${(totals[i] / max) * 100}%"></i>
      <span>${DAYS[weekday(k)].slice(0, 1).toUpperCase()}</span>
    </button>`).join('');
}
$('bars').addEventListener('click', e => {
  const b = e.target.closest('.bar');
  if (b) { viewDay = b.dataset.day; setTab('day'); }
});

/* Rutina */
function renderRoutine(now) {
  const today = dayKey(now);
  const from = dayBounds(addDays(today, -27))[0];
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const x of all(now)) {
    let t = Math.max(x.s, from);
    while (t < x.e) {
      const d = new Date(t);
      const next = Math.min(x.e, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
      grid[weekday(dayKey(t))][d.getHours()] += next - t;
      t = next;
    }
  }

  // Racha: días seguidos con al menos 1 min (hoy cuenta si ya estudiaste)
  let streak = 0, k = dayTotal(today, now) >= M ? today : addDays(today, -1);
  while (dayTotal(k, now) >= M && streak < 3650) { streak++; k = addDays(k, -1); }

  let studied = 0, sum = 0;
  for (let i = 0; i < 28; i++) { const t = dayTotal(addDays(today, -i), now); sum += t; if (t >= M) studied++; }

  const byHour = new Array(24).fill(0);
  grid.forEach(r => r.forEach((v, h) => (byHour[h] += v)));
  const best = byHour.indexOf(Math.max(...byHour));

  $('routineKpis').innerHTML =
    kpi(`${streak} ${streak === 1 ? 'día' : 'días'}`, 'racha') +
    kpi(`${studied}/28`, 'días con estudio') +
    kpi(byHour[best] ? `${best}–${(best + 1) % 24} h` : '—', 'hora fuerte');

  const max = Math.max(...grid.flat(), 1);
  const hours = Array.from({ length: 24 }, (_, i) => (i + DAY_START) % 24);
  let html = '<span></span>' + hours.map(h => `<span class="h">${h % 3 === 0 ? h : ''}</span>`).join('');
  grid.forEach((row, d) => {
    html += `<span class="d">${DAYS[d].slice(0, 1).toUpperCase()}</span>`;
    html += hours.map(h => {
      const v = row[h] / max;
      const bg = row[h] ? `background:rgba(244,180,82,${0.15 + 0.85 * v})` : '';
      return `<span class="c" style="${bg}" title="${DAYS[d]} ${h}:00 · ${fmtDur(row[h])}"></span>`;
    }).join('');
  });
  $('heat').innerHTML = html;
}

/* ---------- Editar o añadir una sesión ---------- */
let editIndex = -1;

function openEdit(i, title) {
  editIndex = i;
  const now = Date.now();
  const x = i >= 0 ? st.sessions[i] : { s: Math.max(dayBounds(viewDay)[0], Math.min(now, dayBounds(viewDay)[1]) - H), e: Math.min(now, dayBounds(viewDay)[1]) };
  $('editTitle').textContent = title || (i >= 0 ? 'Editar sesión' : 'Añadir sesión');
  $('editStart').value = fmtTime(x.s);
  $('editEnd').value = fmtTime(x.e);
  $('editDelete').hidden = i < 0;
  $('editNote').textContent = ''; $('editNote').className = 'note';
  $('edit').showModal();
}

/* Pasa «HH:MM» a ms dentro del día de estudio `key` (las horas antes de las 04:00 son del día siguiente) */
function timeIn(key, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = keyDate(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (h < DAY_START ? 1 : 0), h, m).getTime();
}

$('editForm').addEventListener('submit', e => {
  const key = editIndex >= 0 ? dayKey(st.sessions[editIndex].s) : viewDay;
  const s = timeIn(key, $('editStart').value);
  let en = timeIn(key, $('editEnd').value);
  if (en <= s) en += 24 * H;
  const err = en > Date.now() + M ? 'No puede terminar en el futuro.'
    : en - s > 16 * H ? 'Una sesión no puede pasar de 16 h.'
    : en - s < M ? 'La sesión debe durar al menos 1 min.'
    : st.sessions.some((y, j) => j !== editIndex && y.s < en && y.e > s) ? 'Se solapa con otra sesión.'
    : st.open && en > st.open ? 'Se solapa con la sesión en marcha.'
    : '';
  if (err) {
    e.preventDefault();
    $('editNote').textContent = err; $('editNote').className = 'note err';
    return;
  }
  const before = snapshot();
  if (editIndex >= 0) st.sessions[editIndex] = { s, e: en };
  else st.sessions.push({ s, e: en });
  save();
  toast(editIndex >= 0 ? 'Sesión cambiada' : 'Sesión añadida', before);
  render();
});
$('editCancel').addEventListener('click', () => $('edit').close());
$('editDelete').addEventListener('click', () => {
  const before = snapshot();
  st.sessions.splice(editIndex, 1);
  save();
  $('edit').close();
  toast('Sesión borrada', before);
  render();
});

/* ---------- Arranque ---------- */
window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(render, 1000);
render();

if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js');
}
