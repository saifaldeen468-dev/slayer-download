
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
};
const NAMES = { instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', pinterest: 'Pinterest', tiktok: 'TikTok' };
const ORDER = ['instagram', 'youtube', 'facebook', 'pinterest', 'tiktok'];

const LOGOS = {
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="url(#ig)" stroke-width="2"><defs><linearGradient id="ig" x1="2" y1="22" x2="22" y2="2"><stop offset="0" stop-color="#FDCB52"/><stop offset=".35" stop-color="#F55B4E"/><stop offset=".7" stop-color="#C837AB"/><stop offset="1" stop-color="#6A5CFF"/></linearGradient></defs><rect x="3" y="3" width="18" height="18" rx="5.6"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1.2" fill="url(#ig)" stroke="none"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><path fill="#FF0033" d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8Z"/><path fill="#fff" d="M10 15.4V8.6l5.8 3.4-5.8 3.4Z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1877F2"/><path fill="#fff" d="M15.1 12.6h-2.2V20h-3v-7.4H8.2V10h1.7V8.4c0-1.9 1.1-3 2.9-3 .8 0 1.6.1 1.6.1v1.9h-1c-1 0-1.3.6-1.3 1.2V10h2.4l-.4 2.6Z"/></svg>',
  pinterest: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#E60023"/><path fill="#fff" d="M12.2 5.4c-3.5 0-5.6 2.3-5.6 4.8 0 1.2.6 2.6 1.7 3 .2.1.3 0 .3-.1l.2-.8c0-.1 0-.2-.1-.3-.4-.5-.7-1.3-.7-2.1 0-2.1 1.6-4 4.2-4 2.3 0 3.7 1.4 3.7 3.3 0 2.5-1.1 4.6-2.7 4.6-.9 0-1.6-.8-1.4-1.7.3-1.1.8-2.3.8-3.1 0-.7-.4-1.3-1.2-1.3-1 0-1.7 1-1.7 2.3 0 .8.3 1.4.3 1.4l-1.1 4.6c-.3 1.3 0 2.9 0 3.1 0 .1.2.2.3.1.1-.1 1.4-1.7 1.8-3.2l.6-2.1c.3.6 1.2 1.1 2.1 1.1 2.8 0 4.6-2.5 4.6-5.8 0-2.5-2.1-4.8-5.2-4.8Z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24"><path fill="#25F4EE" d="M14.5 3h2.2c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z"/><path fill="#FE2C55" d="M15.3 3H17.5c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z" opacity=".65"/><path fill="#fff" d="M14.9 3h2.2c.2 1.6 1.2 3 2.8 3.4v2.3c-1.2 0-2.3-.4-3.2-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .5 0 .8.1v2.4a3.2 3.2 0 1 0 2.4 3.1V3Z" opacity=".55"/></svg>',
};

const MODES = [
  { id: 'video', label: 'Video' },
  { id: 'muted', label: 'Muted' },
  { id: 'audio', label: 'MP3' },
];

const state = { items: [], queue: [], running: false, health: null, sheet: null };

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
  const ok = {};
  list.forEach((p) => { ok[p.id] = p.ok !== false; });
  box.innerHTML = ORDER.map((id) => {
    const off = ok[id] === false;
    return `<span class="plat${off ? ' off' : ''}" title="${NAMES[id]}${off ? ' — not working right now' : ''}">${LOGOS[id]}</span>`;
  }).join('');
}

async function health() {
  try {
    const h = await (await fetch('/api/health', { cache: 'no-store' })).json();
    state.health = h;
    const ok = h.ok && !(h.broken || []).length;
    $('dot').classList.toggle('bad', !ok);
    $('statusText').textContent = ok ? 'Ready' : 'Degraded';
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
  const tick = item.status === 'done' ? '<span class="tick">✓</span>' : '';
  const pct = Math.round((item.progress || 0) * 100);
  let right = '';
  if (item.status === 'done') right = `<button class="act save pill" data-save="${item.key}" aria-label="Save to Photos or Files"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v10M8 10.5 12 15l4-4.5"/><path d="M5 19h14"/></svg><span>Save</span></button>`;
  else if (item.status === 'running' || item.status === 'queued') right = `<button class="act" data-stop="${item.key}" aria-label="Stop"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="6" width="3.4" height="12" rx="1.4"/><rect x="13.6" y="6" width="3.4" height="12" rx="1.4"/></svg></button>`;
  else if (item.status === 'error' || item.status === 'stopped') right = `<button class="act" data-remove="${item.key}" aria-label="Remove">×</button>`;

  let metaL = '', metaR = '';
  if (item.status === 'resolving') { metaL = 'Reading link…'; }
  else if (item.status === 'error') { metaL = `<span class="err">${esc(item.error || 'Failed')}</span>`; }
  else if (item.status === 'stopped') { metaL = 'Stopped'; }
  else if (item.status === 'done') { metaL = '100%'; metaR = `<span class="ok">Completed</span>`; }
  else if (item.status === 'running') { metaL = pct + '%'; metaR = fmtSpeed(item.speed) || fmtBytes(item.total); }
  else if (item.status === 'queued') { metaL = 'Waiting…'; }
  else if (item.status === 'ready') { metaL = item.height ? item.height + 'p' : 'Best'; }

  const qlabel = item.mode === 'audio' ? 'MP3' : (item.height ? item.height + 'p' : 'Best');
  const qbtn = item.media ? `<button class="qbtn" data-q="${item.key}">${qlabel}</button>` : '';
  const name = item.status === 'resolving' ? (item.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 38) + '…') : fileName(item);

  return `<div class="row" data-key="${item.key}">
    <div class="thumb">${thumb}${dur}${tick}</div>
    <div class="body">
      <div class="name"><span class="fname">${esc(name)}</span>${qbtn}</div>
      <div class="pbar"><i style="width:${item.status === 'done' ? 100 : pct}%"></i></div>
      <div class="meta"><span>${metaL}</span><span>${metaR}</span></div>
    </div>
    ${right}
  </div>`;
}

function render() {
  const box = $('items');
  box.innerHTML = state.items.map(rowHtml).join('');
  $('empty').hidden = state.items.length > 0;
}

function update(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item) return;
  const el = document.querySelector(`.row[data-key="${key}"]`);
  if (el) el.outerHTML = rowHtml(item); else render();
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

async function pump() {
  if (state.running) return;
  const key = state.queue.shift();
  if (!key) return;
  const item = state.items.find((i) => i.key === key);
  if (!item || item.status !== 'queued') return pump();
  state.running = true;
  try { await run(item); } finally { state.running = false; pump(); }
}

async function run(item) {
  item.status = 'running';
  update(item.key);
  try {
    const r = await fetch('/api/download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: item.url, mode: item.mode, height: item.height, title: (item.media && item.media.title) || '' }),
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
        item.total = job.total || (job.size || null);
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
function openSheet(key) {
  const item = state.items.find((i) => i.key === key);
  if (!item || !item.media) return;
  state.sheet = key;
  $('sheetTitle').textContent = 'Quality · ' + NAMES[item.platform];
  $('sheetModes').innerHTML = MODES.map((m) => `<button data-mode="${m.id}" class="${item.mode === m.id ? 'on' : ''}">${m.label}</button>`).join('');
  paintSheetQualities(item);
  $('sheet').hidden = false;
}
function paintSheetQualities(item) {
  const qs = (item.media && item.media.qualities) || [];
  if (item.mode === 'audio') { $('sheetQ').innerHTML = '<button class="on">MP3 · best audio</button>'; return; }
  $('sheetQ').innerHTML = qs.map((q) => `<button data-h="${q.height}" class="${item.height === q.height ? 'on' : ''}">${q.label || q.height + 'p'}</button>`).join('')
    || '<button class="on">Best available</button>';
}
function closeSheet() { $('sheet').hidden = true; state.sheet = null; }

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-q],[data-stop],[data-remove],[data-mode],[data-h],[data-save],#sheetClose,#sheet');
  if (!t) return;
  if (t.id === 'sheetClose' || t.id === 'sheet') return closeSheet();
  const key = state.sheet;
  const item = state.items.find((i) => i.key === key);
  if (t.dataset.save) return saveItem(t.dataset.save);
  if (t.dataset.q) return openSheet(t.dataset.q);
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

health();
render();
setInterval(health, 60000);
