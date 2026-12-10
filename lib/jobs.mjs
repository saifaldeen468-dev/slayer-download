// Slayer download (SLD) — download jobs with live progress.
import { mkdtemp, rm, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import * as fsMod from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { YTDLP, FFMPEG, cookieArgs, classifyError } from './ytdlp.mjs';
import { selectorFor } from './extract.mjs';

const TTL_MS = 1000 * 60 * 45;      // a finished file lives 45 minutes
const MAX_ACTIVE = 2;               // small box: two yt-dlp at a time
const jobs = new Map();
const queue = [];
let active = 0;

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function getJob(id) {
  return jobs.get(id) || null;
}

export function createJob({ url, platform, mode, height, title }) {
  const id = newId();
  const job = {
    id, url, platform, mode, height, title,
    state: 'queued', progress: 0, speed: null, eta: null, total: null,
    error: null, file: null, filename: null, mime: null, createdAt: Date.now(),
  };
  jobs.set(id, job);
  queue.push(job);
  pump();
  return job;
}

function pump() {
  while (active < MAX_ACTIVE && queue.length) {
    const job = queue.shift();
    active++;
    runJob(job)
      .catch((e) => { job.state = 'error'; job.error = { code: 'unknown', message: String(e.message || e) }; })
      .finally(() => { active--; pump(); });
  }
}

function publicJob(job) {
  return {
    id: job.id, state: job.state, progress: job.progress, speed: job.speed, eta: job.eta,
    total: job.total, error: job.error, filename: job.filename,
    downloadUrl: job.state === 'done' ? `/download/${job.id}` : null,
    size: job.size || null,
  };
}

export const jobView = publicJob;

async function runJob(job) {
  const dir = await mkdtemp(path.join(tmpdir(), 'sld-'));
  job.dir = dir;
  job.state = 'running';

  const out = path.join(dir, 'media.%(ext)s');
  const args = [
    '--no-playlist', '--no-warnings', '--newline', '--no-part',
    '--socket-timeout', '20', '--retries', '3',
    '-f', selectorFor(job.mode, job.height),
    '-o', out,
    '--progress-template',
    'download:SLDPROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s',
    ...cookieArgs(job.platform),
  ];

  const ff = FFMPEG.includes('/') ? ['--ffmpeg-location', FFMPEG] : [];
  if (job.mode === 'audio') {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0', ...ff);
  } else {
    args.push('--merge-output-format', 'mp4', ...ff);
  }
  args.push(job.url);

  const code = await new Promise((resolve) => {
    const proc = spawn(YTDLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    job.proc = proc;
    let buf = '', errText = '';
    const onData = (d) => {
      buf += d.toString();
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        if (line.startsWith('SLDPROG ')) {
          const [, dl, total, est, speed, eta] = line.split(' ');
          const t = Number(total) || Number(est) || 0;
          const d2 = Number(dl) || 0;
          if (t > 0) {
            job.progress = Math.min(0.99, d2 / t);
            job.total = t;
          }
          job.speed = Number(speed) > 0 ? Number(speed) : null;
          job.eta = Number(eta) > 0 ? Number(eta) : null;
        }
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', (d) => { onData(d); errText += d.toString(); });
    proc.on('error', (e) => { errText += String(e); resolve(-1); });
    proc.on('close', (c) => { job.errText = errText; resolve(c); });
  });

  if (code !== 0) {
    job.state = 'error';
    job.error = classifyError(job.errText || '');
    await rm(dir, { recursive: true, force: true }).catch(() => {});
    scheduleCleanup(job.id, 1000 * 60 * 10);
    return;
  }

  const files = (await readdir(dir)).filter((f) => !f.endsWith('.part'));
  const main = files.find((f) => /\.(mp4|mp3|m4a|webm|mov|mkv|jpg|png)$/i.test(f)) || files[0];
  if (!main) {
    job.state = 'error';
    job.error = { code: 'unknown', message: 'التنزيل خلص لكن الملف مش موجود.' };
    return;
  }
  const full = path.join(dir, main);
  const st = await stat(full);
  job.file = full;
  job.size = st.size;
  job.filename = safeName(job.title || 'sld', main);
  job.mime = mimeFor(main);
  job.progress = 1;
  job.state = 'done';
  scheduleCleanup(job.id, TTL_MS);
}

function mimeFor(name) {
  const e = name.split('.').pop().toLowerCase();
  return ({ mp4: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', jpg: 'image/jpeg', png: 'image/png' })[e] || 'application/octet-stream';
}

function safeName(title, filename) {
  const ext = filename.split('.').pop();
  const base = String(title).replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'sld';
  return `${base}.${ext}`;
}

function scheduleCleanup(id, ms) {
  setTimeout(async () => {
    const job = jobs.get(id);
    if (!job) return;
    if (job.dir) await rm(job.dir, { recursive: true, force: true }).catch(() => {});
    jobs.delete(id);
  }, ms).unref?.();
}

export function streamFile(job, res) {
  if (!job?.file || !existsSync(job.file)) return false;
  const name = encodeURIComponent(job.filename);
  const ext = job.file.split('.').pop();
  res.writeHead(200, {
    'Content-Type': job.mime,
    'Content-Length': job.size,
    'Content-Disposition': `attachment; filename="sld.${ext}"; filename*=UTF-8''${name}`,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  const r = fsMod.createReadStream(job.file);
  r.pipe(res);
  r.on('error', () => { try { res.destroy(); } catch {} });
  return true;
}
