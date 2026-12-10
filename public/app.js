// Slayer download (SLD) — client.
const $ = (id) => document.getElementById(id);
const el = {
  url: $('url'), go: $('goBtn'), paste: $('pasteBtn'), hint: $('hint'),
  platforms: $('platforms'), result: $('result'), thumb: $('thumb'), badge: $('badge'),
  title: $('title'), by: $('by'), qualities: $('qualities'), dl: $('dlBtn'),
  progressCard: $('progressCard'), pfill: $('pfill'), pstate: $('pstate'),
  ppct: $('ppct'), pmeta: $('pmeta'), save: $('saveBtn'), dot: $('dot'),
  statusText: $('statusText'), statusBtn: $('statusBtn'), ver: $('ver'),
};

const state = { media: null, platform: null, mode: 'video', height: null, jobId: null, poll: null, health: null };

const HOSTS = {
  youtube: ['youtube.com', 'youtu.be'],
  tiktok: ['tiktok.com'],
  instagram: ['instagram.com', 'instagr.am'],
  pinterest: ['pinterest.com', 'pin.it'],
};

function detect(url) {
  try {
    const h = new URL(url.trim()).hostname.replace(/^www\./, '').toLowerCase();
    for (const [k, list] of Object.entries(HOSTS)) {
      if (list.some((d) => h === d || h.endsWith('.' + d))) return k;
    }
  } catch {}
  return null;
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

// ---- platform chips ----
function paintPlatforms(p) {
  [...el.platforms.children].forEach((c) => {
    c.classList.toggle('on', c.dataset.p === p);
    c.classList.toggle('off', !!p && c.dataset.p !== p);
  });
}

el.url.addEventListener('input', () => {
  const p = detect(el.url.value);
  paintPlatforms(p);
  el.hint.textContent = '';
  el.hint.classList.remove('bad');
});

el.paste.addEventListener('click', async () => {
  try {
    const t = await navigator.clipboard.readText();
    if (t) { el.url.value = t.trim(); el.url.dispatchEvent(new Event('input')); resolve(); }
  } catch {
    el.url.focus();
    el.hint.textContent = 'الصق الرابط يدويًا (المتصفح منع الوصول للحافظة).';
  }
});

// ---- health chip ----
async function health() {
  try {
    const r = await fetch('/api/health');
    const h = await r.json();
    state.health = h;
    el.ver.textContent = h.ytdlp ? `yt-dlp ${h.ytdlp}` : '';
    const broken = h.broken || [];
    if (!broken.length) { el.dot.className = 'dot'; el.statusText.textContent = 'جاهز'; }
    else { el.dot.className = 'dot warn'; el.statusText.textContent = `${broken.length} منصة متعطلة`; }
  } catch {
    el.dot.className = 'dot bad'; el.statusText.textContent = 'غير متصل';
  }
}
el.statusBtn.addEventListener('click', async () => {
  await health();
  const h = state.health;
  if (!h) return;
  const names = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', pinterest: 'Pinterest' };
  const lines = Object.entries(h.canary || {}).map(([k, v]) =>
    `${names[k] || k}: ${v.ok ? 'شغال' : (v.message || 'متعطل')}`);
  el.hint.classList.remove('bad');
  el.hint.textContent = lines.join(' · ') || 'لسه بيختبر المنصات.';
});

// ---- resolve ----
async function resolve() {
  const url = el.url.value.trim();
  if (!url) { el.hint.textContent = 'الصق رابط الأول.'; el.hint.classList.add('bad'); return; }
  const p = detect(url);
  if (!p) { el.hint.textContent = 'الرابط مش من يوتيوب/تيك توك/إنستجرام/بينترست.'; el.hint.classList.add('bad'); return; }

  el.go.disabled = true;
  el.go.querySelector('.go-label').textContent = 'بيجيب الجودات…';
  el.hint.textContent = '';
  el.hint.classList.remove('bad');
  try {
    const r = await fetch('/api/resolve', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const j = await r.json();
    if (!j.ok) {
      el.hint.textContent = j.message || 'مقدرتش أجيب الرابط.';
      el.hint.classList.add('bad');
      return;
    }
    state.media = j.media;
    state.platform = j.platform;
    state.height = j.media.qualities[0]?.height || null;
    renderMedia();
  } catch {
    el.hint.textContent = 'السيرفر مش راد. جرّب تاني.';
    el.hint.classList.add('bad');
  } finally {
    el.go.disabled = false;
    el.go.querySelector('.go-label').textContent = 'هات الجودات';
  }
}

function renderMedia() {
  const m = state.media;
  el.result.hidden = false;
  el.badge.textContent = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', pinterest: 'Pinterest' }[state.platform];
  el.title.textContent = m.title;
  const bits = [m.uploader, fmtDur(m.duration)].filter(Boolean);
  el.by.textContent = bits.join(' · ');
  if (m.thumbnail) {
    el.thumb.style.backgroundImage = `url("${m.thumbnail.replace(/"/g, '')}")`;
  } else {
    el.thumb.style.backgroundImage = 'none';
  }
  renderQualities();
  el.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderQualities() {
  const m = state.media;
  el.qualities.innerHTML = '';
  if (state.mode === 'audio') {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'q on';
    row.innerHTML = `<span class="radio"></span><span class="qlabel">MP3</span>
      <span class="qnote">صوت فقط</span><span class="spacer"></span>
      <span class="qsize">${m.audioSize ? '~' + fmtBytes(m.audioSize) : ''}</span>`;
    el.qualities.appendChild(row);
    state.height = null;
    return;
  }
  m.qualities.forEach((q, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'q' + (q.height === state.height ? ' on' : '') + (i === 0 ? ' rec' : '');
    const extra = [q.fps ? `${q.fps}fps` : '', q.ext ? q.ext.toUpperCase() : ''].filter(Boolean).join(' · ');
    b.innerHTML = `<span class="radio"></span>
      <span class="qlabel">${q.label}</span>
      <span class="qnote">${extra}</span>
      <span class="spacer"></span>
      <span class="qsize">${q.size ? fmtBytes(q.size) : ''}</span>`;
    b.addEventListener('click', () => { state.height = q.height; renderQualities(); });
    el.qualities.appendChild(b);
  });
}

document.querySelectorAll('.seg-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach((x) => {
      x.classList.remove('on'); x.setAttribute('aria-selected', 'false');
    });
    b.classList.add('on'); b.setAttribute('aria-selected', 'true');
    state.mode = b.dataset.mode;
    renderQualities();
  });
});

el.go.addEventListener('click', resolve);
el.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') resolve(); });

// ---- download ----
el.dl.addEventListener('click', async () => {
  if (!state.media) return;
  el.dl.disabled = true;
  el.progressCard.hidden = false;
  el.progressCard.classList.remove('done', 'err');
  el.pfill.style.width = '2%';
  el.ppct.textContent = '0%';
  el.pstate.textContent = 'جاري التجهيز…';
  el.pmeta.textContent = '';
  el.save.hidden = true;

  try {
    const r = await fetch('/api/download', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        url: el.url.value.trim(), mode: state.mode,
        height: state.mode === 'audio' ? null : state.height,
        title: state.media.title,
      }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.message || 'failed');
    state.jobId = j.job.id;
    poll();
  } catch (e) {
    fail(e.message || 'مقدرتش أبدأ التنزيل.');
  }
});

function fail(msg) {
  el.progressCard.classList.add('err');
  el.pstate.textContent = msg;
  el.pfill.style.width = '100%';
  el.ppct.textContent = '';
  el.dl.disabled = false;
}

function poll() {
  clearTimeout(state.poll);
  fetch(`/api/job/${state.jobId}`).then((r) => r.json()).then((j) => {
    const job = j.job;
    if (!job) return fail('المهمة ضاعت.');
    if (job.state === 'error') return fail(job.error?.message || 'التنزيل فشل.');
    if (job.state === 'done') {
      el.progressCard.classList.add('done');
      el.pfill.style.width = '100%';
      el.ppct.textContent = '100%';
      el.pstate.textContent = 'خلص ✓';
      el.pmeta.textContent = job.size ? fmtBytes(job.size) : '';
      el.save.hidden = false;
      el.save.href = job.downloadUrl;
      el.save.setAttribute('download', job.filename || 'sld');
      el.dl.disabled = false;
      return;
    }
    const pct = Math.round((job.progress || 0) * 100);
    el.pfill.style.width = `${Math.max(2, pct)}%`;
    el.ppct.textContent = `${pct}%`;
    el.pstate.textContent = job.state === 'queued' ? 'في الطابور…' : 'جاري التنزيل…';
    const bits = [];
    if (job.speed) bits.push(`${fmtBytes(job.speed)}/s`);
    if (job.total) bits.push(fmtBytes(job.total));
    if (job.eta) bits.push(`باقي ${fmtDur(job.eta)}`);
    el.pmeta.textContent = bits.join(' · ');
    state.poll = setTimeout(poll, 900);
  }).catch(() => { state.poll = setTimeout(poll, 1500); });
}

health();
setInterval(health, 60_000);

// ---- add to home screen ----
(() => {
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
  setTimeout(show, 1200);   // Android Chrome fires the event late; anything else still gets the button

  btn.addEventListener('click', async () => {
    // Android / Chrome: use the real install prompt.
    if (deferred) {
      const d = deferred;
      deferred = null;
      try { d.prompt(); await d.userChoice; } catch {}
      return;
    }
    // iPhone Safari and anything without a prompt: show the steps.
    if (tip) tip.hidden = false;
  });
  if (close) close.addEventListener('click', () => { tip.hidden = true; });
  if (tip) tip.addEventListener('click', (e) => { if (e.target === tip) tip.hidden = true; });
})();
