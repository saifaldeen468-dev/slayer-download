
// ---- splash: capped, always falls through to the app ----
(function () {
  const sp = document.getElementById('splash');
  if (!sp) return;
  const bar = document.getElementById('spBar'), pct = document.getElementById('spPct');
  let p = 0, done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    if (bar) bar.style.width = '100%';
    if (pct) pct.textContent = 'Loading… 100%';
    setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 450); }, 160);
  };
  const timer = setInterval(() => {
    p = Math.min(100, p + 7 + Math.random() * 14);
    if (bar) bar.style.width = p + '%';
    if (pct) pct.textContent = 'Loading… ' + Math.round(p) + '%';
    if (p >= 100) finish();
  }, 85);
  setTimeout(finish, 2200);                       // hard cap
  window.addEventListener('error', finish, { once: true });
})();
// Slayer Downloader (SLD) — paste a link, it resolves and downloads the best quality.
const $ = (id) => document.getElementById(id);

const HOSTS = {
  instagram: ['instagram.com', 'instagr.am'],
  youtube: ['youtube.com', 'youtu.be'],
  facebook: ['facebook.com', 'fb.watch', 'fb.com', 'fb.me'],
  pinterest: ['pinterest.com', 'pin.it'],
  tiktok: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  twitter: ['x.com', 'twitter.com', 't.co'],
};
const NAMES = { instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', pinterest: 'Pinterest', tiktok: 'TikTok', twitter: 'X' };
const ORDER = ['instagram', 'youtube', 'facebook', 'pinterest', 'tiktok', 'twitter'];

const LOGOS = {
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="url(#ig)" stroke-width="2"><defs><linearGradient id="ig" x1="2" y1="22" x2="22" y2="2"><stop offset="0" stop-color="#FDCB52"/><stop offset=".35" stop-color="#F55B4E"/><stop offset=".7" stop-color="#C837AB"/><stop offset="1" stop-color="#6A5CFF"/></linearGradient></defs><rect x="3" y="3" width="18" height="18" rx="5.6"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1.2" fill="url(#ig)" stroke="none"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><path fill="#FF0033" d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8Z"/><path fill="#fff" d="M10 15.4V8.6l5.8 3.4-5.8 3.4Z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1877F2"/><path fill="#fff" d="M15.1 12.6h-2.2V20h-3v-7.4H8.2V10h1.7V8.4c0-1.9 1.1-3 2.9-3 .8 0 1.6.1 1.6.1v1.9h-1c-1 0-1.3.6-1.3 1.2V10h2.4l-.4 2.6Z"/></svg>',
  pinterest: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#E60023"/><path fill="#fff" d="M12.2 5.4c-3.5 0-5.6 2.3-5.6 4.8 0 1.2.6 2.6 1.7 3 .2.1.3 0 .3-.1l.2-.8c0-.1 0-.2-.1-.3-.4-.5-.7-1.3-.7-2.1 0-2.1 1.6-4 4.2-4 2.3 0 3.7 1.4 3.7 3.3 0 2.5-1.1 4.6-2.7 4.6-.9 0-1.6-.8-1.4-1.7.3-1.1.8-2.3.8-3.1 0-.7-.4-1.3-1.2-1.3-1 0-1.7 1-1.7 2.3 0 .8.3 1.4.3 1.4l-1.1 4.6c-.3 1.3 0 2.9 0 3.1 0 .1.2.2.3.1.1-.1 1.4-1.7 1.8-3.2l.6-2.1c.3.6 1.2 1.1 2.1 1.1 2.8 0 4.6-2.5 4.6-5.8 0-2.5-2.1-4.8-5.2-4.8Z"/></svg>',
  twitter: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#0f1419"/><path fill="#fff" d="M16.9 6.5h1.9l-4.2 4.8 4.9 6.2h-3.8l-3-3.7-3.4 3.7H6.4l4.5-5.1L6.2 6.5h3.9l2.7 3.4 3.1-3.4Zm-.7 9.9h1L9.6 7.5h-1l7.6 8.9Z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24"><path fill="#25F4EE" d="M14.5 3h2.2c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z"/><path fill="#FE2C55" d="M15.3 3H17.5c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z" opacity=".65"/><path fill="#fff" d="M14.9 3h2.2c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z" opacity=".55"/></svg>',
};

const MODES = [
  { id: 'video', label: 'Video' },
  { id: 'muted', label: 'Muted' },
  { id: 'audio', label: 'MP3' },
];

const state = { items: [], queue: [], active: 0, limit: 3, health: null, sheet: null };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmtBytes(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}
const fmtSpeed = (n) => (n ? fmtBytes(n) + '/s' : '');
function fmtDur(s) {
  if (!s) return '';
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}
function detect(url) {
  try {
    const h = new URL(url.trim()).hostname.replace(/^www\./, '').toLowerCase();
    for (const [k, list] of Object.entries(HOSTS)) if (list.some((d) => h === d || h.endsWith('.' + d))) return k;
  } catch {}
  return null;
}
function links() {
  return ($('url').value || '').split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s));
}
function fileName(item) {
  const t = (item.media && item.media.title) || 'video';
  const base = t.replace(/[^\w\s.-]+/g, '').replace(/\s+/g, '_').slice(0, 42) || 'video';
  const tag = item.mode === 'audio' ? 'audio' : (item.height ? item.height + 'p' : 'best');
  return `${base}_${tag}.${item.mode === 'audio' ? 'mp3' : 'mp4'}`;
}

// ---------------------------------------------------------------- platforms
function renderPlatforms() {
  const box = $('platforms');
  const list = (state.health && state.health.platforms) || [];
  const st = {};
  list.forEach((p) => { st[p.id] = p.state || (p.ok === false ? 'down' : (p.ok === true ? 'up' : 'unknown')); });
  box.innerHTML = ORDER.map((id) => {
    const s2 = st[id] || 'unknown';
    const cls = s2 === 'down' ? ' off' : (s2 === 'unknown' ? ' quiet' : '');
    const note = s2 === 'down' ? ' — not working right now' : (s2 === 'unknown' ? '' : '');
    return `<span class="plat${cls}" title="${NAMES[id]}${note}">${LOGOS[id]}</span>`;
  }).join('');
}

async function health() {
  try {
    const h = await (await fetch('/api/health', { cache: 'no-store' })).json();
    state.health = h;
    const downs = (h.platforms || []).filter((p) => p.state === 'down').map((p) => NAMES[p.id] || p.id);
    $('dot').classList.remove('bad');
    $('statusText').textContent = downs.length ? ('Ready · ' + downs.join(', ') + ' down') : 'Ready';
    if ($('ver')) $('ver').textContent = h.ytdlp ? `yt-dlp ${h.ytdlp}` : '';
    renderPlatforms();
  } catch {
    $('dot').classList.add('bad');
    $('statusText').textContent = 'Offline';
  }
}

// ---------------------------------------------------------------- rows
function rowHtml(item) {
  const m = item.media;
  const thumb = m && m.thumbnail
    ? `<img src="${esc(m.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#3C465A" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4-2.5-4-2.5Z"/></svg>`;
  const dur = m && m.duration ? `<span class="dur">${fmtDur(m.duration)}</span>` : '';
  const pct = item.status === 'done' ? 100 : Math.round((item.progress || 0) * 100);

  const qlabel = item.mode === 'audio' ? 'MP3' : (item.height ? item.height + 'p' : 'Best');
  const ext = (item.mode === 'audio' ? 'MP3' : ((m && m.qualities && m.qualities[0] && m.qualities[0].ext) || 'MP4')).toUpperCase();
  const badge = item.status === 'resolving' ? '<span class="badge">Reading link…</span>'
    : `<span class="badge">${qlabel} · ${ext}</span>`;

  let line = '';
  if (item.status === 'error') line = `<span class="err">${esc(item.error || 'Failed')}</span>`;
  else if (item.status === 'canceled' || item.status === 'stopped') line = 'Canceled';
  else if (item.status === 'done') line = item.note ? `<span class="warn">${esc(item.note)}</span>` : `<span class="ok">Completed</span>`;
  else if (item.status === 'queued') line = 'Waiting in queue… · 0%';
  else if (item.status === 'running') {
    if (item.paused) line = 'Paused';
    else {
      const parts = [];
      if (item.speed) parts.push(fmtSpeed(item.speed));
      if (item.done || item.total) parts.push(`${fmtBytes(item.done)} / ${fmtBytes(item.total)}`);
      line = parts.join(' · ') || 'Starting…';
    }
  }
  else if (item.status === 'ready') line = 'Ready';

  const controls = [];
  if (item.status === 'done') {
    controls.push(`<button class="ico save" data-save="${item.key}" aria-label="Save"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v10M8 10.5 12 15l4-4.5"/><path d="M5 19h14"/></svg></button>`);
    controls.push(`<a class="ico open" href="${item.saveUrl}?inline=1" target="_blank" rel="noopener" aria-label="Open"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg></a>`);
  } else if (item.status === 'running') {
    controls.push(item.paused
      ? `<button class="ico" data-resume="${item.key}" aria-label="Resume"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg></button>`
      : `<button class="ico" data-pause="${item.key}" aria-label="Pause"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5.5" width="3.6" height="13" rx="1.4"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.4"/></svg></button>`);
    controls.push(`<button class="ico" data-cancel="${item.key}" aria-label="Cancel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`);
  } else if (item.status === 'queued') {
    controls.push(`<button class="ico" data-cancel="${item.key}" aria-label="Cancel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`);
  } else if (item.status === 'error' || item.status === 'canceled' || item.status === 'stopped') {
    controls.push(`<button class="ico" data-remove="${item.key}" aria-label="Remove"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`);
  }

  const name = item.status === 'resolving' ? (item.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 38) + '…') : fileName(item);

  return `<div class="row" data-key="${item.key}">
    <div class="thumb">${thumb}${dur}</div>
    <div class="body">
      <div class="name">${esc(name)}</div>
      ${badge}
      <div class="pline">
        <div class="pbar"><i style="width:${pct}%"></i></div>
        <span class="pct">${pct}%</span>
      </div>
      <div class="meta"><span>${line}</span></div>
    </div>
    <div class="ctrls">${controls.join('')}</div>
  </div>`;
}

function render() {
  const box = $('items');
  box.innerHTML = state.items.map(rowHtml).join('');
  $('empty').hidden = state.items.length > 0;
  $('dlCard').hidden = state.items.length === 0;
  renderHead();
  renderBusy();
}

function renderHead() {
  const n = state.items.length;
  if (!n) return;
  const done = state.items.filter((i) => i.status === 'done').length;
  const total = state.items.reduce((a, i) => a + (i.status === 'done' ? 1 : (i.progress || 0)), 0);
  const pct = Math.round((total / n) * 100);
  const pl = state.items.find((i) => i.media && i.media.playlist);
  $('listTitle').textContent = pl ? `Playlist Download (${n} ${n === 1 ? 'item' : 'items'})` : `Downloads (${n} ${n === 1 ? 'item' : 'items'})`;
  $('listSub').textContent = `${done} of ${n} downloaded · ${pct}% total progress`;
  $('listBar').style.width = pct + '%';
}

function update(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item) return;
  const el = document.querySelector(`.row[data-key="${key}"]`);
  if (el) el.outerHTML = rowHtml(item); else render();
  renderHead();
  renderBusy();
}

// ---------------------------------------------------------------- resolve + download
async function start() {
  const list = links();
  const hint = $('hint');
  hint.classList.remove('bad');
  if (!list.length) { hint.textContent = 'Paste a link that starts with https://'; hint.classList.add('bad'); return; }
  const good = list.filter((u) => detect(u));
  if (!good.length) { hint.textContent = 'That link is not from a supported site.'; hint.classList.add('bad'); return; }
  $('url').value = '';
  const btn = $('goBtn');
  btn.disabled = true;
  for (const url of good) {
    const item = { key: 'i' + Date.now() + Math.random().toString(36).slice(2, 6), url, platform: detect(url),
      media: null, mode: 'video', height: 0, status: 'resolving', progress: 0, speed: null, total: null,
      jobId: null, saveUrl: null, error: null };
    state.items.unshift(item);
    render();
    try {
      const r = await fetch('/api/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      const data = await r.json();
      if (data.ok && data.playlist && data.playlist.items && data.playlist.items.length) {
        const pl = data.playlist;
        const idx = state.items.indexOf(item);
        if (idx >= 0) state.items.splice(idx, 1);
        const rows = pl.items.map((it, n) => ({
          key: 'p' + Date.now() + n + Math.random().toString(36).slice(2, 5),
          url: it.url, platform: detect(it.url) || item.platform,
          media: { title: it.title, thumbnail: it.thumbnail, duration: it.duration, qualities: [], playlist: pl.title },
          mode: 'video', height: 0, status: 'ready', progress: 0, speed: null, total: null,
          jobId: null, saveUrl: null, error: null,
        }));
        state.items.splice(Math.max(0, idx), 0, ...rows);
        render();
        hint.textContent = `Playlist: ${pl.count}${pl.truncated ? '+' : ''} videos added to the queue.`;
        rows.forEach((r) => enqueue(r));
        continue;
      }
      if (data.ok && data.media) {
        item.media = data.media;
        item.height = (data.media.qualities && data.media.qualities[0]) ? data.media.qualities[0].height : 0;
        item.status = 'ready';
      } else {
        item.status = 'error';
        item.error = data.message || 'Could not read that link.';
      }
    } catch {
      item.status = 'error';
      item.error = 'Network dropped. Try again.';
    }
    update(item.key);
    if (item.status === 'ready') enqueue(item);
  }
  btn.disabled = false;
}

function enqueue(item) {
  item.status = 'queued';
  item.progress = 0;
  state.queue.push(item.key);
  update(item.key);
  pump();
}

function pump() {
  while (state.active < state.limit && state.queue.length) {
    const key = state.queue.shift();
    const item = state.items.find((i) => i.key === key);
    if (!item || item.status !== 'queued') continue;
    state.active += 1;
    run(item).finally(() => { state.active = Math.max(0, state.active - 1); pump(); });
  }
  renderBusy();
}

function renderBusy() {
  const el = $('busy');
  if (!el) return;
  const n = state.active;
  el.hidden = n === 0;
  el.textContent = n === 1 ? '1 downloading' : n + ' downloading at once';
}

async function run(item) {
  item.status = 'running';
  update(item.key);
  try {
    const r = await fetch('/api/download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: item.url, mode: item.mode, height: item.height, title: (item.media && item.media.title) || '', trim: item.trim || null }),
    });
    const data = await r.json();
    if (!data.ok || !data.job) throw new Error((data.error && data.error.message) || 'Could not start the download.');
    item.jobId = data.job.id;
    await poll(item);
  } catch (e) {
    item.status = 'error';
    item.error = e.message || 'Could not start the download.';
    update(item.key);
  }
}

function poll(item) {
  return new Promise((resolve) => {
    const tick = async () => {
      if (item.status === 'stopped' || !state.items.includes(item)) return resolve();
      try {
        const j = await (await fetch('/api/job/' + item.jobId, { cache: 'no-store' })).json();
        const job = j.job || j;
        item.progress = job.progress || 0;
        item.speed = job.speed || null;
        item.done = job.done || item.done || null;
        item.paused = !!job.paused;
        item.total = job.total || (job.size || null);
        item.note = job.note || null;
        if (job.state === 'done') {
          item.status = 'done';
          item.progress = 1;
          item.size = job.size || item.total || null;
          item.saveUrl = job.downloadUrl || ('/download/' + item.jobId);
          update(item.key);
          try { histAdd(item); } catch {}
          if (!$('histSheet').hidden) renderHistory();
          return resolve();
        }
        if (job.state === 'canceled') {
          item.status = 'canceled';
          item.progress = 0;
          update(item.key);
          return resolve();
        }
        if (job.state === 'error') {
          item.status = 'error';
          item.error = (job.error && job.error.message) || 'The download failed.';
          update(item.key);
          return resolve();
        }
        update(item.key);
      } catch {}
      setTimeout(tick, 1200);
    };
    tick();
  });
}

// ---------------------------------------------------------------- quality sheet
function parseTime(v) {
  if (!v) return 0;
  const parts = String(v).trim().split(':').map((x) => parseFloat(x) || 0);
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}
function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(sec / 60), s2 = sec % 60;
  return m + ':' + String(s2).padStart(2, '0');
}
function openSheet(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item || !item.media) return;
  state.sheet = key;
  $('sheetTitle').textContent = 'Quality · ' + NAMES[item.platform];
  $('sheetModes').innerHTML = MODES.map((m) => `<button data-mode="${m.id}" class="${item.mode === m.id ? 'on' : ''}">${m.label}</button>`).join('');
  paintSheetQualities(item);
  const tr = item.trim || {};
  $('trimStart').value = tr.start ? fmtClock(tr.start) : '';
  $('trimEnd').value = tr.end ? fmtClock(tr.end) : '';
  $('sheet').hidden = false;
}
function paintSheetQualities(item) {
  const qs = (item.media && item.media.qualities) || [];
  if (item.mode === 'audio') { $('sheetQ').innerHTML = '<button class="on">MP3 · best audio</button>'; return; }
  $('sheetQ').innerHTML = qs.map((q) => `<button data-h="${q.height}" class="${item.height === q.height ? 'on' : ''}">${q.label || q.height + 'p'}</button>`).join('')
    || '<button class="on">Best available</button>';
}
function readTrim() {
  const item = state.items.find((i) => i.key === state.sheet);
  if (!item) return;
  const a = parseTime($('trimStart').value), b = parseTime($('trimEnd').value);
  if (b > a && b > 0) item.trim = { start: a, end: b }; else item.trim = null;
  update(item.key);
}
$('trimStart').addEventListener('input', readTrim);
$('trimEnd').addEventListener('input', readTrim);

function closeSheet() { $('sheet').hidden = true; state.sheet = null; }

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-q],[data-stop],[data-remove],[data-mode],[data-h],[data-save],[data-pause],[data-resume],[data-cancel],#sheetClose,#sheet');
  if (!t) return;
  if (t.id === 'sheetClose' || t.id === 'sheet') return closeSheet();
  const key = state.sheet;
  const item = state.items.find((i) => i.key === key);
  if (t.dataset.save) return saveItem(t.dataset.save);
  if (t.dataset.q) return openSheet(t.dataset.q);
  if (t.dataset.pause || t.dataset.resume) {
    const key2 = t.dataset.pause || t.dataset.resume;
    const it = state.items.find((i) => i.key === key2);
    if (!it || !it.jobId) return;
    const action = t.dataset.pause ? 'pause' : 'resume';
    it.paused = action === 'pause';
    update(it.key);
    fetch('/api/job/' + it.jobId + '/' + action, { method: 'POST' }).catch(() => {});
    return;
  }
  if (t.dataset.cancel) {
    const it = state.items.find((i) => i.key === t.dataset.cancel);
    if (it) {
      if (it.jobId) fetch('/api/job/' + it.jobId + '/cancel', { method: 'POST' }).catch(() => {});
      it.status = 'canceled';
      state.items = state.items.filter((i) => i.key !== it.key);
      render();
    }
    return;
  }
  if (t.dataset.stop) {
    const it = state.items.find((i) => i.key === t.dataset.stop);
    if (it) { it.status = 'stopped'; update(it.key); }
    return;
  }
  if (t.dataset.remove) {
    state.items = state.items.filter((i) => i.key !== t.dataset.remove);
    render();
    return;
  }
  if (!item) return;
  if (t.dataset.mode) {
    item.mode = t.dataset.mode;
    if (item.mode === 'audio') item.height = 0;
    openSheet(item.key);
    return;
  }
  if (t.dataset.h) {
    item.height = Number(t.dataset.h);
    closeSheet();
    if (item.status === 'done' || item.status === 'error' || item.status === 'stopped') {
      item.status = 'queued';
      state.queue.push(item.key);
      pump();
    } else {
      update(item.key);
    }
  }
});

// ---------------------------------------------------------------- history (on this device)
const HIST_KEY = 'sld.history.v1';
const HIST_MAX = 80;
const FILE_TTL_MS = 45 * 60 * 1000;   // the server keeps a finished file this long

function histLoad() {
  try {
    const raw = localStorage.getItem(HIST_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
function histWrite(list) {
  try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, HIST_MAX))); } catch {}
}
function histAdd(item) {
  const list = histLoad().filter((h) => h.url !== item.url || h.filename !== fileName(item));
  list.unshift({
    at: Date.now(),
    url: item.url,
    platform: item.platform,
    title: (item.media && item.media.title) || '',
    filename: fileName(item),
    mode: item.mode,
    height: item.height || 0,
    size: item.total || null,
    saveUrl: item.saveUrl || null,
  });
  histWrite(list);
}
function ago(ts) {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const days = Math.floor(h / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return days + 'd ago';
  const dt = new Date(ts);
  return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function renderHistory() {
  const list = histLoad();
  const box = $('histList');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<p class="hempty">Nothing downloaded yet. Everything you download shows up here, on this device.</p>';
    return;
  }
  box.innerHTML = list.map((h, i) => {
    const fresh = h.saveUrl && (Date.now() - h.at) < FILE_TTL_MS;
    const meta = [NAMES[h.platform] || h.platform, h.mode === 'audio' ? 'MP3' : (h.height ? h.height + 'p' : 'Best'), h.size ? fmtBytes(h.size) : '', ago(h.at)]
      .filter(Boolean).join(' · ');
    return `<div class="hrow">
      <span class="hdot">${LOGOS[h.platform] || ''}</span>
      <div class="hbody">
        <div class="hname">${esc(h.filename)}</div>
        <div class="hmeta"><span>${esc(meta)}</span>${fresh ? '' : '<span class="exp">· file expired</span>'}</div>
      </div>
      ${fresh ? `<button class="hact" data-hsave="${i}">Save</button>` : `<button class="hact again" data-hagain="${i}">Again</button>`}
    </div>`;
  }).join('');
}

function openHistory() {
  renderHistory();
  $('histSheet').hidden = false;
}

async function saveFromHistory(i) {
  const h = histLoad()[i];
  if (!h || !h.saveUrl) return;
  const name = h.filename || 'slayer-download.mp4';
  try {
    toast('Preparing the file…', 20000);
    const res = await fetch(h.saveUrl);
    if (!res.ok) throw new Error('gone');
    const blob = await res.blob();
    const file = new File([blob], name, { type: blob.type || 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      toast('Choose “Save Video” for Photos, or “Save to Files”.', 7000);
      await navigator.share({ files: [file], title: name });
      return;
    }
    throw new Error('no share');
  } catch {
    const a = document.createElement('a');
    a.href = h.saveUrl; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Saved to your Downloads. Open it, tap Share, then Save Video or Save to Files.', 8000);
  }
}

// ---------------------------------------------------------------- save to Photos / Files
function toast(msg, ms) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), ms || 5200);
}

async function saveItem(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item || !item.saveUrl) return;
  const name = fileName(item);
  const type = item.mode === 'audio' ? 'audio/mpeg' : 'video/mp4';
  try {
    toast('Preparing the file…', 20000);
    const res = await fetch(item.saveUrl);
    if (!res.ok) throw new Error('fetch failed');
    const blob = await res.blob();
    const file = new File([blob], name, { type: blob.type || type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      toast('Choose “Save Video” for Photos, or “Save to Files”.', 7000);
      await navigator.share({ files: [file], title: name });
      return;
    }
    throw new Error('share not available');
  } catch (e) {
    // No share sheet (or it failed): fall back to a normal download link.
    const a = document.createElement('a');
    a.href = item.saveUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Saved to your Downloads. In Safari open it, tap Share, then Save Video or Save to Files.', 8000);
  }
}

// ---------------------------------------------------------------- shared link
// An iOS Shortcut (or any app) can open the app with ?url=<link>; start it straight away.
function sharedLink() {
  const q = new URLSearchParams(location.search);
  const raw = q.get('url') || q.get('text') || (location.hash ? location.hash.slice(1) : '');
  if (!raw) return null;
  const m = decodeURIComponent(raw).match(/https?:\/\/[^\s"'<>]+/);
  return m ? m[0] : null;
}

// ---------------------------------------------------------------- notifications
const PUSH = { on: false, reg: null };

function pushButton(on) {
  const b = $('notifyBtn');
  PUSH.on = on;
  const off = localStorage.getItem('sld.notif') === 'off';
  if (b) {
    b.hidden = false;
    b.textContent = on ? 'Notifications on' : (off ? 'Notifications off' : 'Notify me');
    b.classList.toggle('on', on);
  }
  const sw = $('setNotif');
  if (sw) {
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  const st = $('setNotifState');
  if (st) st.textContent = on
    ? 'On · this phone gets a ping when a download finishes'
    : 'Off · no ping when a download finishes';
}

async function pushSetup() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  try {
    PUSH.reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  } catch { return; }
  let sub = null;
  try { sub = await PUSH.reg.pushManager.getSubscription(); } catch {}
  pushButton(!!sub);
}

async function pushEnable() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications are blocked. Allow them in Settings › Slayer Downloader.', 8000); return; }
    const reg = await navigator.serviceWorker.ready;
    const k = (await (await fetch('/api/push/key', { cache: 'no-store' })).json()).key;
    if (!k) { toast('Notifications are not available right now.', 6000); return; }
    const pad = (x) => (x + '='.repeat((4 - (x.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(pad(k));
    const key = new Uint8Array([...raw].map((c) => c.charCodeAt(0)));
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!r.ok) throw new Error('save failed');
    localStorage.setItem('sld.notif', 'on');
    pushButton(true);
    toast('Notifications on. You will hear about a download when it finishes.', 6000);
    fetch('/api/push/test', { method: 'POST' }).catch(() => {});
  } catch (e) {
    toast('Could not turn on notifications. On iPhone, add the app to your home screen first.', 8000);
  }
}

async function pushDisable() {
  try {
    const reg = PUSH.reg || await navigator.serviceWorker.ready;
    let sub = null;
    try { sub = await reg.pushManager.getSubscription(); } catch {}
    if (sub) {
      const endpoint = sub.endpoint;
      try { await sub.unsubscribe(); } catch {}
      await fetch('/api/push/unsubscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    localStorage.setItem('sld.notif', 'off');
    pushButton(false);
    toast('Notifications off. You will not hear about finished downloads.', 5000);
  } catch {
    toast('Could not turn notifications off. Try again.', 5000);
  }
}

// ---------------------------------------------------------------- settings
function setSheet(open) {
  const sh = $('setSheet');
  if (!sh) return;
  sh.hidden = !open;
  $('gearBtn').classList.toggle('on', open);
}

function showSpeed(mbps, when) {
  const val = $('setSpeedVal');
  if (!val) return;
  val.innerHTML = '<b class="speed-num">' + mbps.toFixed(1) + '</b> Mb/s';
  const note = $('setNote');
  if (note && when) note.textContent = 'Measured ' + when + ' from this phone to the server.';
}

async function runSpeedTest() {
  const btn = $('speedBtn'), stage = $('boltStage'), val = $('setSpeedVal'), label = $('speedBtnLabel');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  label.textContent = 'Testing';
  val.textContent = 'Measuring…';
  stage.classList.add('run');
  const note = $('setNote');
  if (note) note.textContent = 'Measuring the link from this phone to the server...';
  const t0 = performance.now();
  let bytes = 0;
  try {
    const r = await fetch('/api/speedtest?bytes=6000000&t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('bad');
    if (r.body && r.body.getReader) {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
      }
    } else {
      bytes = (await r.arrayBuffer()).byteLength;
    }
  } catch {
    stage.classList.remove('run');
    btn.disabled = false;
    label.textContent = 'Test';
    val.textContent = 'Could not measure. Try again.';
    return;
  }
  const secs = Math.max(0.05, (performance.now() - t0) / 1000);
  const mbps = (bytes * 8 / 1e6) / secs;
  // let the bolt finish its beat so the effect is actually seen
  await new Promise((r) => setTimeout(r, 850));
  stage.classList.remove('run');
  btn.disabled = false;
  label.textContent = 'Again';
  const when = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  localStorage.setItem('sld.speed', JSON.stringify({ mbps, when }));
  showSpeed(mbps, when);
}

function boot() {
  health();
  pushSetup();
  try {
    const last = JSON.parse(localStorage.getItem('sld.speed') || 'null');
    if (last && last.mbps) showSpeed(last.mbps, last.when);
  } catch {}
  const shared = sharedLink();
  if (shared) {
    $('url').value = shared;
    history.replaceState(null, '', location.pathname);
    start();
  }
}

// ---------------------------------------------------------------- wiring
$('goBtn').addEventListener('click', start);
$('url').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); start(); } });
$('url').addEventListener('input', () => { $('hint').textContent = ''; $('hint').classList.remove('bad'); });
$('pasteBtn').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) { $('url').value = text.trim(); start(); }
  } catch { $('url').focus(); $('hint').textContent = 'Press Ctrl/⌘+V to paste.'; }
});
$('notifyBtn').addEventListener('click', () => { if (!PUSH.on) pushEnable(); });
$('gearBtn').addEventListener('click', () => setSheet($('setSheet').hidden));
$('setClose').addEventListener('click', () => setSheet(false));
$('setSheet').addEventListener('click', (e) => { if (e.target === $('setSheet')) setSheet(false); });
$('setNotif').addEventListener('click', () => { if (PUSH.on) pushDisable(); else pushEnable(); });
$('speedBtn').addEventListener('click', runSpeedTest);
$('histBtn').addEventListener('click', openHistory);
$('histClose').addEventListener('click', () => { $('histSheet').hidden = true; });
$('histClear').addEventListener('click', () => { histWrite([]); renderHistory(); });
document.addEventListener('click', (e) => {
  const save = e.target.closest('[data-hsave]');
  if (save) return saveFromHistory(Number(save.dataset.hsave));
  const again = e.target.closest('[data-hagain]');
  if (again) {
    const h = histLoad()[Number(again.dataset.hagain)];
    if (!h) return;
    $('histSheet').hidden = true;
    $('url').value = h.url;
    start();
  }
});

$('statusBtn').addEventListener('click', async () => {
  await health();
  const off = ((state.health && state.health.platforms) || []).filter((p) => p.ok === false).map((p) => NAMES[p.id] || p.id);
  $('hint').textContent = off.length ? 'Not working right now: ' + off.join(', ') : 'All platforms working.';
});

// ---- add to home screen ----
(function () {
  const btn = $('installBtn'), tip = $('iosTip'), close = $('iosTipClose');
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const ua = navigator.userAgent || '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (standalone()) return;
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.addEventListener('click', async () => {
    if (deferred) { deferred.prompt(); deferred = null; btn.hidden = true; return; }
    if (isIOS) { tip.hidden = false; return; }
    btn.hidden = true;
  });
  if (close) close.addEventListener('click', () => { tip.hidden = true; });
  setTimeout(() => { if (!deferred && !isIOS && !standalone()) btn.hidden = true; }, 4000);
})();

render();
boot();
setInterval(health, 60000);
