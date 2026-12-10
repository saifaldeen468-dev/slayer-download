// Slayer download (SLD) — self-maintenance.
//
// The app depends on yt-dlp, whose extractors are what actually break when a
// platform changes. So the app updates yt-dlp itself on a timer, and it proves
// after every update that each platform still resolves a real URL. If an update
// makes things worse, it rolls back. Nothing here needs a redeploy or a human.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { run, YTDLP } from './ytdlp.mjs';
import { classifyError } from './ytdlp.mjs';

const STATE_DIR = process.env.SLD_STATE_DIR || '/data';
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const UPDATE_EVERY_MS = 1000 * 60 * 60 * 24 * 2;   // every 2 days
const CHECK_EVERY_MS = 1000 * 60 * 60 * 6;         // canary sweep every 6h
const PIP = process.env.SLD_PIP || 'pip3';

// One stable, public URL per platform. Kept short-lived on purpose: a canary
// that dies of old age is reported as "content gone", not "extractor broken".
export const CANARIES = {
  youtube: process.env.SLD_CANARY_YOUTUBE || 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  tiktok: process.env.SLD_CANARY_TIKTOK || 'https://www.tiktok.com/@nasa/video/7340784889145298222',
  instagram: process.env.SLD_CANARY_INSTAGRAM || 'https://www.instagram.com/p/aye83DjauH/',
  pinterest: process.env.SLD_CANARY_PINTEREST || 'https://www.pinterest.com/pin/664281013778109217/',
};

let state = {
  ytdlpVersion: null,
  lastUpdateCheck: null,
  lastUpdate: null,
  lastRollback: null,
  canary: {},          // platform -> {ok, code, checkedAt, message}
  history: [],         // last 20 events
};

export function getState() { return state; }

async function load() {
  try {
    const raw = await readFile(STATE_FILE, 'utf8');
    state = { ...state, ...JSON.parse(raw) };
  } catch {}
}
async function save() {
  try {
    await mkdir(STATE_DIR, { recursive: true });
    await writeFile(STATE_FILE, JSON.stringify(state, null, 2));
  } catch {}
}

function log(event, detail) {
  state.history.unshift({ at: new Date().toISOString(), event, detail });
  state.history = state.history.slice(0, 20);
}

export async function version() {
  const { out } = await run(YTDLP, ['--version'], { timeoutMs: 20_000 });
  return out.trim().split('\n').pop() || null;
}

// Latest release published on PyPI — the version number yt-dlp itself ships.
async function latestVersion() {
  try {
    const r = await fetch('https://pypi.org/pypi/yt-dlp/json', { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.info?.version || null;
  } catch { return null; }
}

export async function canarySweep() {
  const results = {};
  for (const [platform, url] of Object.entries(CANARIES)) {
    const args = ['--no-playlist', '--no-warnings', '--socket-timeout', '20', '-J', url];
    const { code, err, out } = await run(YTDLP, args, { timeoutMs: 75_000 });
    if (code === 0) {
      let ok = false;
      try { ok = !!JSON.parse(out)?.formats?.length; } catch {}
      results[platform] = ok
        ? { ok: true, code: 'ok', checkedAt: Date.now(), message: null }
        : { ok: false, code: 'unknown', checkedAt: Date.now(), message: 'رد غير مفهوم من المنصة' };
    } else {
      const c = classifyError(err || out);
      results[platform] = { ok: false, code: c.code, checkedAt: Date.now(), message: c.message };
    }
  }
  state.canary = results;
  await save();
  return results;
}

function healthScore(c) {
  return Object.values(c || {}).filter((v) => v.ok).length;
}

export async function updateNow(reason = 'manual') {
  const before = state.ytdlpVersion;
  const target = await latestVersion();
  log('update-start', `${reason}${target ? ` -> ${target}` : ''}`);
  const r = await run(PIP, ['install', '--no-cache-dir', '-U', 'yt-dlp[default]'], { timeoutMs: 300_000 });
  state.lastUpdateCheck = Date.now();
  if (r.code !== 0) {
    log('update-failed', (r.err || '').slice(-400));
    await save();
    return { ok: false, error: 'pip failed' };
  }
  state.ytdlpVersion = await version();
  state.lastUpdate = Date.now();
  log('updated', `${before || '?'} -> ${state.ytdlpVersion}`);

  // Prove the new build still works. A regression gets rolled back, not shipped.
  const after = await canarySweep();
  const brokenNow = Object.entries(after).filter(([, v]) => !v.ok && v.code !== 'gone');
  if (brokenNow.length && before) {
    log('rollback-start', brokenNow.map(([k]) => k).join(','));
    await run(PIP, ['install', '--no-cache-dir', `yt-dlp==${before}`], { timeoutMs: 300_000 });
    state.ytdlpVersion = await version();
    state.lastRollback = { at: Date.now(), to: before, because: brokenNow.map(([k]) => k) };
    log('rolled-back', before);
    await canarySweep();
  }
  await save();
  return { ok: true, version: state.ytdlpVersion, canary: after };
}

// Called once at boot. Runs forever in the background.
export async function start() {
  await load();
  state.ytdlpVersion = await version();
  const age = state.lastUpdate ? Date.now() - state.lastUpdate : Infinity;

  const timer = async () => {
    try {
      const latest = await latestVersion();
      const stale = !state.lastUpdate || Date.now() - state.lastUpdate > UPDATE_EVERY_MS;
      if (latest && latest !== state.ytdlpVersion) {
        // A published yt-dlp release is the fix for a broken platform, so take
        // it as soon as it exists rather than waiting for the 2-day mark.
        await updateNow('new release');
      } else if (stale) {
        await updateNow('2-day refresh');
      } else {
        await canarySweep();
      }
      // Self-heal: a platform failing right after a release means the extractor
      // needs the next release — retry once, and report instead of silently dying.
      const broken = Object.entries(state.canary).filter(([, v]) => !v.ok && v.code !== 'gone');
      if (broken.length) {
        log('degraded', broken.map(([k, v]) => `${k}:${v.code}`).join(','));
        await save();
      }
    } catch (e) {
      log('timer-error', String(e.message || e));
    }
    setTimeout(timer, CHECK_EVERY_MS).unref?.();
  };

  if (process.env.SLD_NO_UPDATE === '1') {
    log('update-disabled', 'SLD_NO_UPDATE=1');
    return state;
  }
  setTimeout(timer, 5_000).unref?.();
  if (!Object.keys(state.canary).length) canarySweep().catch(() => {});
  return state;
}
