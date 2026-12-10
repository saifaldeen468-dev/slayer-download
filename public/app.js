// Slayer download (SLD) — client with a real download queue.
const $ = (id) => document.getElementById(id);

const HOSTS = {
  youtube: ['youtube.com', 'youtu.be'],
  tiktok: ['tiktok.com'],
  instagram: ['instagram.com', 'instagr.am'],
  pinterest: ['pinterest.com', 'pin.it'],
};
const PLATFORM_NAMES = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', pinterest: 'Pinterest' };
const MODES = [
  { id: 'video', label: 'فيديو' },
  { id: 'muted', label: 'بدون صوت' },
  { id: 'audio', label: 'MP3' },
];

const state = { items: [], queue: [], running: false, health: null };

function detect(url) {
  try {
    const h = new URL(url.trim()).hostname.replace(/^www\./, '').toLowerCase();
    for (const [k, list] of Object.entries(HOSTS)) {
      if (list.some((d) => h === d || h.endsWith('.' + d))) return k;
    }
  } catch {}
  return null;
}

function links() {
  return ($('url').value || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
}

function fmtBytes(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}
function fmtDur(s) {
  if (!s) return '';
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function paintPlatforms() {
  const found = new Set(links().map(detect).filter(Boolean));
  [...$('platforms').children].forEach((c) => {
    c.classList.toggle('on', found.has(c.dataset.p));
    c.classList.toggle('off', found.size > 0 && !found.has(c.dataset.p));
  });
}

async function health() {
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    const h = await r.json();
    state.health = h;
    const ok = h.ok && !(h.broken || []).length;
    $('dot').classList.toggle('bad', !ok);
    $('statusText').textContent = ok ? 'جاهز' : 'فيه مشكلة';
    if ($('ver')) $('ver').textContent = h.ytdlp ? `yt-dlp ${h.ytdlp}` : '';
  } catch {
    $('dot').classList.add('bad');
    $('statusText').textContent = 'مش متاح';
  }
}

function defaultQuality(media) {
  const q = (media.qualities || [])[0];
  return q ? q.height : 0;
}

// ---------------------------------------------------------------- resolve
async function resolveAll() {
  const list = links();
  const hint = $('hint');
  hint.classList.remove('bad');
  if (!list.length) {
    hint.textContent = 'حط رابط صحيح يبدأ بـ https://';
    hint.classList.add('bad');
    return;
  }
  const unsupported = list.filter((u) => !detect(u));
  const good = list.filter((u) => detect(u));
  if (!good.length) {
    hint.textContent = 'الروابط دي مش من يوتيوب أو تيك توك أو إنستجرام أو بينترست.';
    hint.classList.add('bad');
    return;
  }

  const btn = $('goBtn');
  btn.disabled = true;
  state.items = [];
  $('items').innerHTML = '';
  $('queue').hidden = false;
  $('dlAll').hidden = true;

  for (let i = 0; i < good.length; i++) {
    const url = good[i];
    btn.querySelector('.go-label').textContent = good.length > 1 ? `بيجيب الجودات ${i + 1}/${good.length}…` : 'بيجيب الجودات…';
    const item = {
      key: 'i' + Date.now() + i, url, platform: detect(url), media: null,
      mode: 'video', quality: null, status: 'loading', progress: 0, error: null, jobId: null, saveUrl: null,
    };
    state.items.push(item);
    renderItem(item);
    try {
      const r = await fetch('/api/resolve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }),
      });
      const data = await r.json();
      if (data.ok && data.media) {
        item.media = data.media;
        item.status = 'ready';
        item.quality = defaultQuality(data.media);
      } else {
        item.status = 'error';
        item.error = data.message || 'مش قادر أجيب الجودات.';
      }
    } catch {
      item.status = 'error';
      item.error = 'الشبكة قطعت. جرّب تاني.';
    }
    renderItem(item);
  }

  btn.disabled = false;
  btn.querySelector('.go-label').textContent = 'هات الجودات';
  if (unsupported.length) {
    hint.textContent = `اتجاهل ${unsupported.length} رابط مش مدعوم.`;
    hint.classList.add('bad');
  }
  const ready = state.items.filter((i) => i.status === 'ready');
  $('dlAll').hidden = ready.length < 2;
  $('qCount').textContent = String(ready.length);
}

// ---------------------------------------------------------------- rendering
function renderItem(item) {
  let node = document.querySelector('[data-key="' + item.key + '"]');
  if (!node) {
    node = document.createElement('article');
    node.className = 'item';
    node.dataset.key = item.key;
    $('items').appendChild(node);
  }
  const m = item.media;
  const thumb = m && m.thumbnail ? '<img src="' + esc(m.thumbnail) + '" alt="" loading="lazy" />' : '<span class="ph"></span>';
  const badge = PLATFORM_NAMES[item.platform] || item.platform || '';
  const sub = m ? [m.uploader, fmtDur(m.duration)].filter(Boolean).join(' · ') : '';

  let body = '';
  if (item.status === 'loading') {
    body = '<p class="loading">بجيب الجودات…</p>';
  } else if (item.status === 'error') {
    body = '<p class="err">' + esc(item.error) + '</p>';
  } else {
    const chips = item.mode === 'audio'
      ? '<button class="qchip on" data-h="0">MP3 · أعلى جودة</button>'
      : (m.qualities || []).map((q, idx) =>
          '<button class="qchip' + (item.quality === q.height ? ' on' : '') + '" data-h="' + q.height + '">' +
          esc(q.label) + (idx === 0 ? '<i>الأفضل</i>' : '') + '</button>').join('');
    body =
      '<div class="seg small" role="tablist">' +
      MODES.map((md) => '<button class="seg-btn' + (item.mode === md.id ? ' on' : '') + '" data-mode="' + md.id + '" role="tab">' + md.label + '</button>').join('') +
      '</div><div class="qchips">' + chips + '</div>';
  }

  let prog = '';
  if (item.status === 'downloading' || item.status === 'queued') {
    const pct = Math.round((item.progress || 0) * 100);
    prog = '<div class="prog"><div class="pbar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="prow"><span>' + (item.status === 'queued' ? 'في الانتظار…' : 'جاري التنزيل…') + '</span>' +
      '<span class="mono">' + pct + '%</span></div></div>';
  }
  const save = item.saveUrl ? '<a class="save" href="' + esc(item.saveUrl) + '" download>احفظ الملف</a>' : '';

  node.innerHTML =
    '<div class="item-top">' +
      '<div class="thumb">' + thumb + '</div>' +
      '<div class="item-meta"><span class="badge">' + esc(badge) + '</span>' +
      '<h3>' + esc(m ? m.title : 'رابط') + '</h3><p class="by">' + esc(sub) + '</p></div>' +
      '<button class="item-x" type="button" aria-label="شيل">×</button>' +
    '</div>' + body + prog + save;

  node.querySelectorAll('.seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      item.mode = b.dataset.mode;
      item.quality = item.mode === 'audio' ? 0 : defaultQuality(item.media);
      renderItem(item);
    });
  });
  node.querySelectorAll('.qchip').forEach((b) => {
    b.addEventListener('click', () => {
      item.quality = Number(b.dataset.h) || 0;
      enqueue(item);
    });
  });
  node.querySelector('.item-x').addEventListener('click', () => removeItem(item));
}

function removeItem(item) {
  state.queue = state.queue.filter((k) => k !== item.key);
  state.items = state.items.filter((i) => i.key !== item.key);
  const n = document.querySelector('[data-key="' + item.key + '"]');
  if (n) n.remove();
  $('qCount').textContent = String(state.items.length);
  if (!state.items.length) $('queue').hidden = true;
}

// ---------------------------------------------------------------- queue
function enqueue(item) {
  if (!item.media || item.status === 'downloading') return;
  item.status = 'queued';
  item.progress = 0;
  item.error = null;
  item.saveUrl = null;
  if (!state.queue.includes(item.key)) state.queue.push(item.key);
  renderItem(item);
  pumpQueue();
}

function byKey(k) { return state.items.find((i) => i.key === k); }

function pumpQueue() {
  if (state.running) return;
  const key = state.queue.shift();
  if (!key) return;
  const item = byKey(key);
  if (!item) return pumpQueue();
  state.running = true;
  run(item).finally(() => {
    state.running = false;
    pumpQueue();
  });
}

async function run(item) {
  item.status = 'downloading';
  item.progress = 0;
  renderItem(item);
  try {
    const r = await fetch('/api/download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: item.url, mode: item.mode, height: item.quality || 0, title: (item.media && item.media.title) || '' }),
    });
    const data = await r.json();
    if (!data.ok || !data.job) throw new Error('bad');
    item.jobId = data.job.id;
  } catch {
    item.status = 'error';
    item.error = 'مش قادر أبدأ التنزيل. جرّب تاني.';
    renderItem(item);
    return;
  }

  await new Promise((resolve) => {
    const tick = async () => {
      let job;
      try {
        const r = await fetch('/api/job/' + item.jobId, { cache: 'no-store' });
        job = (await r.json()).job;
      } catch {
        setTimeout(tick, 2000);
        return;
      }
      if (!job) return resolve();
      if (job.state === 'done') {
        item.status = 'done';
        item.progress = 1;
        item.saveUrl = job.downloadUrl;
        renderItem(item);
        return resolve();
      }
      if (job.state === 'error') {
        item.status = 'error';
        item.error = (job.error && job.error.message) || 'التنزيل فشل.';
        renderItem(item);
        return resolve();
      }
      item.progress = job.progress || 0;
      renderItem(item);
      setTimeout(tick, 1200);
    };
    tick();
  });
}

$('dlAll').addEventListener('click', () => {
  state.items.filter((i) => i.media).forEach((i) => {
    i.status = 'queued';
    i.progress = 0;
    i.error = null;
    i.saveUrl = null;
    if (i.mode === 'audio') i.quality = 0;
    if (!state.queue.includes(i.key)) state.queue.push(i.key);
    renderItem(i);
  });
  pumpQueue();
});

// ---------------------------------------------------------------- input
$('url').addEventListener('input', () => {
  paintPlatforms();
  const n = links().length;
  $('count').textContent = n > 1 ? n + ' روابط' : '';
  $('hint').textContent = '';
  $('hint').classList.remove('bad');
});
$('url').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); resolveAll(); }
});
$('goBtn').addEventListener('click', resolveAll);
$('pasteBtn').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      const cur = $('url').value.trim();
      $('url').value = (cur ? cur + '\n' : '') + text.trim();
      $('url').dispatchEvent(new Event('input'));
    }
  } catch {
    $('url').focus();
    $('hint').textContent = 'الصق بالزرار الأيمن أو Ctrl+V.';
  }
});
$('statusBtn').addEventListener('click', async () => {
  await health();
  const h = state.health || {};
  const broken = (h.broken || []).map((p) => PLATFORM_NAMES[p] || p).join('، ');
  $('hint').textContent = broken ? 'المنصات المتعطلة: ' + broken : 'كل المنصات شغالة.';
});

// ---- add to home screen ----
(function () {
  const btn = $('installBtn'), tip = $('iosTip'), close = $('iosTipClose');
  if (!btn) return;
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const ua = navigator.userAgent || '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  const show = () => { if (!standalone()) btn.hidden = false; };
  const hide = () => { btn.hidden = true; };

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show(); });
  window.addEventListener('appinstalled', () => { deferred = null; hide(); });
  window.matchMedia('(display-mode: standalone)').addEventListener('change', (e) => { if (e.matches) hide(); });
  if (isIOS && !standalone()) show();
  setTimeout(show, 1200);

  btn.addEventListener('click', async () => {
    if (deferred) {
      const d = deferred;
      deferred = null;
      try { d.prompt(); await d.userChoice; } catch (err) {}
      return;
    }
    if (tip) tip.hidden = false;
  });
  if (close) close.addEventListener('click', () => { tip.hidden = true; });
  if (tip) tip.addEventListener('click', (e) => { if (e.target === tip) tip.hidden = true; });
})();

health();
setInterval(health, 60000);
