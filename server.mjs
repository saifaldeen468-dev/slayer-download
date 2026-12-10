// Slayer download (SLD) — HTTP server. No npm dependencies on purpose:
// fewer moving parts to break on a small box.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detect, resolveUrl, platforms } from './lib/extract.mjs';
import { createJob, getJob, jobView, streamFile } from './lib/jobs.mjs';
import * as selfupdate from './lib/selfupdate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
};

// Tiny per-IP limiter. Enough to stop a stray loop from hammering the box.
const hits = new Map();
function allow(ip) {
  const now = Date.now();
  const win = hits.get(ip) || { n: 0, t: now };
  if (now - win.t > 60_000) { win.n = 0; win.t = now; }
  win.n++;
  hits.set(ip, win);
  return win.n <= 60;
}

const json = (res, code, body) => {
  const s = JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(s);
};

async function body(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 32_000) break;
  }
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

const server = http.createServer(async (req, res) => {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'x';
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'content-type',
    });
    return res.end();
  }

  try {
    if (p === '/api/health') {
      const st = selfupdate.getState();
      const canary = st.canary || {};
      const broken = Object.entries(canary).filter(([, v]) => !v.ok && v.code !== 'gone').map(([k]) => k);
      return json(res, 200, {
        ok: broken.length === 0,
        ytdlp: st.ytdlpVersion,
        lastUpdate: st.lastUpdate,
        lastUpdateCheck: st.lastUpdateCheck,
        lastRollback: st.lastRollback,
        canary,
        broken,
        platforms: platforms(),
        uptime: Math.round(process.uptime()),
      });
    }

    if (p === '/api/platforms') return json(res, 200, { platforms: platforms() });

    if (p === '/api/resolve' && req.method === 'POST') {
      if (!allow(ip)) return json(res, 429, { ok: false, code: 'rate', message: 'استنى شوية وجرب تاني.' });
      const { url: link } = await body(req);
      if (!link || typeof link !== 'string') return json(res, 400, { ok: false, code: 'bad', message: 'محتاج رابط.' });
      const platform = detect(link);
      if (!platform) return json(res, 400, { ok: false, code: 'unsupported', message: 'الرابط ده مش من يوتيوب أو تيك توك أو إنستجرام أو بينترست.' });
      const out = await resolveUrl(link.trim(), platform.id);
      return json(res, out.ok ? 200 : 422, { ...out, platform: platform.id, platformName: platform.name });
    }

    if (p === '/api/download' && req.method === 'POST') {
      if (!allow(ip)) return json(res, 429, { ok: false, code: 'rate', message: 'استنى شوية وجرب تاني.' });
      const b = await body(req);
      if (!b.url) return json(res, 400, { ok: false, message: 'محتاج رابط.' });
      const platform = detect(b.url);
      if (!platform) return json(res, 400, { ok: false, code: 'unsupported', message: 'الرابط غير مدعوم.' });
      const mode = ['video', 'muted', 'audio'].includes(b.mode) ? b.mode : 'video';
      const job = createJob({
        url: b.url.trim(),
        platform: platform.id,
        mode,
        height: Number(b.height) || null,
        title: typeof b.title === 'string' ? b.title : '',
      });
      return json(res, 200, { ok: true, job: jobView(job) });
    }

    if (p.startsWith('/api/job/')) {
      const job = getJob(p.slice('/api/job/'.length));
      if (!job) return json(res, 404, { ok: false, message: 'مفيش مهمة بالرقم ده.' });
      return json(res, 200, { ok: true, job: jobView(job) });
    }

    if (p.startsWith('/download/')) {
      const job = getJob(p.slice('/download/'.length));
      if (!job || job.state !== 'done') { res.writeHead(404); return res.end('not found'); }
      if (streamFile(job, res)) return;
      res.writeHead(404); return res.end('not found');
    }

    // static
    const rel = p === '/' ? '/index.html' : p;
    const file = path.join(PUB, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': path.extname(file) === '.html' ? 'no-store' : 'public, max-age=300',
    });
    res.end(data);
  } catch (e) {
    if (res.headersSent) { try { res.destroy(); } catch {} return; }
    if (e.code === 'ENOENT') { res.writeHead(404); return res.end('not found'); }
    json(res, 500, { ok: false, message: 'خطأ في السيرفر.' });
  }
});

// Cookies can arrive as env vars (SLD_COOKIES_YOUTUBE, SLD_COOKIES_TIKTOK, ...)
// because a free host has an ephemeral disk. Written out before first use.
async function materializeCookies() {
  const dir = process.env.SLD_COOKIE_DIR || '/data/cookies';
  try {
    await mkdir(dir, { recursive: true });
    for (const [k, v] of Object.entries(process.env)) {
      const m = /^SLD_COOKIES_([A-Z]+)$/.exec(k);
      if (!m || !v) continue;
      await writeFile(path.join(dir, `${m[1].toLowerCase()}.txt`), v);
    }
  } catch {}
}

server.listen(PORT, HOST, async () => {
  await materializeCookies();
  console.log(`SLD listening on http://${HOST}:${PORT}`);
  selfupdate.start().catch((e) => console.error('selfupdate:', e.message));
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000); });
}
