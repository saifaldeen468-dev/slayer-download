// Slayer download (SLD) — yt-dlp process helpers.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

export const YTDLP = process.env.SLD_YTDLP || 'yt-dlp';
export const FFMPEG = process.env.SLD_FFMPEG || 'ffmpeg';
export const COOKIE_DIR = process.env.SLD_COOKIE_DIR || '/data/cookies';

// A cookies.txt the owner drops in for a platform fixes IP/age/bot checks.
export function cookieArgs(platform) {
  const f = `${COOKIE_DIR}/${platform}.txt`;
  return existsSync(f) ? ['--cookies', f] : [];
}

export function run(bin, args, { onLine, timeoutMs = 0 } = {}) {
  return new Promise((resolve) => {
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', buf = '';
    const timer = timeoutMs
      ? setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} }, timeoutMs)
      : null;
    proc.stdout.on('data', (d) => {
      const s = d.toString();
      out += s;
      if (!onLine) return;
      buf += s;
      const parts = buf.split('\n');
      buf = parts.pop();
      for (const line of parts) onLine(line);
    });
    proc.stderr.on('data', (d) => {
      const s = d.toString();
      err += s;
      if (!onLine) return;
      for (const line of s.split('\n')) if (line.trim()) onLine(line);
    });
    proc.on('error', (e) => { if (timer) clearTimeout(timer); resolve({ code: -1, out, err: err + String(e) }); });
    proc.on('close', (code) => { if (timer) clearTimeout(timer); resolve({ code, out, err }); });
  });
}

// Turn a yt-dlp error into a machine-readable class so the UI can be honest
// about why something failed instead of showing a generic spinner crash.
export function classifyError(text = '') {
  const t = text.toLowerCase();
  const rules = [
    [/confirm you.?re not a bot|sign in to confirm/, 'ip_block', 'المنصة رافضة السيرفر (تحقق بشري). الحل: كوكيز أو بروكسي.'],
    [/private video|video unavailable|this video is not available|has been removed|does not exist|404|no video formats found|unable to find/i, 'gone', 'المحتوى غير متاح أو محذوف.'],
    [/login required|log in|rate.?limit|429|too many requests/, 'auth', 'المنصة طلبت تسجيل دخول أو حدّدت عدد الطلبات.'],
    [/unsupported url|no suitable extractor/i, 'unsupported', 'الرابط غير مدعوم.'],
    [/timed out|timeout|temporary failure|connection reset|getaddrinfo/, 'network', 'مشكلة شبكة مؤقتة. جرّب تاني.'],
  ];
  for (const [re, code, msg] of rules) if (re.test(t)) return { code, message: msg };
  return { code: 'unknown', message: 'حصل خطأ غير متوقع.' };
}
