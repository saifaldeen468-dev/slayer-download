// Slayer download (SLD) — platform detection + metadata shaping.
import { run, YTDLP, cookieArgs, classifyError } from './ytdlp.mjs';

const PLATFORMS = [
  { id: 'youtube', name: 'YouTube', hosts: ['youtube.com', 'youtu.be', 'music.youtube.com', 'm.youtube.com'] },
  { id: 'tiktok', name: 'TikTok', hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'] },
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com', 'instagr.am'] },
  { id: 'pinterest', name: 'Pinterest', hosts: ['pinterest.com', 'pin.it', 'pinterest.co.uk', 'pinterest.de', 'pinterest.fr'] },
];

export function detect(url = '') {
  let host = '';
  try { host = new URL(url.trim()).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; }
  for (const p of PLATFORMS) {
    if (p.hosts.some((h) => host === h || host.endsWith('.' + h))) return p;
  }
  return null;
}

export const platforms = () => PLATFORMS.map((p) => ({ id: p.id, name: p.name }));

function pickSize(f) {
  if (f.filesize) return f.filesize;
  if (f.filesize_approx) return f.filesize_approx;
  return null;
}

// Quality list is built from what the source actually exposes, never a fixed menu.
export function shape(info, platformId) {
  const formats = Array.isArray(info.formats) ? info.formats : [];
  const video = formats.filter((f) => f.vcodec && f.vcodec !== 'none');
  const audio = formats.filter((f) => f.vcodec === 'none' && f.acodec && f.acodec !== 'none');

  const byHeight = new Map();
  for (const f of video) {
    const h = f.height || 0;
    if (!h) continue;
    const prev = byHeight.get(h);
    const better =
      !prev ||
      (f.ext === 'mp4' && prev.ext !== 'mp4') ||
      (f.ext === prev.ext && (f.tbr || 0) > (prev.tbr || 0));
    if (better) byHeight.set(h, f);
  }

  const qualities = [...byHeight.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([height, f]) => ({
      height,
      label: `${height}p`,
      fps: f.fps || null,
      ext: f.ext || 'mp4',
      size: pickSize(f),
      // Approx audio size added on top when the user keeps sound.
      hasAudio: f.acodec && f.acodec !== 'none',
    }));

  // Sources that expose no separate video tracks (some Pinterest pins) still
  // have one downloadable file — surface it as a single real option.
  if (!qualities.length) {
    const any = formats.filter((f) => f.vcodec !== 'none' || f.url).sort((a, b) => (pickSize(b) || 0) - (pickSize(a) || 0))[0];
    if (any) {
      qualities.push({
        height: any.height || 0,
        label: any.height ? `${any.height}p` : (any.format_note || 'أفضل جودة متاحة'),
        fps: any.fps || null,
        ext: any.ext || 'mp4',
        size: pickSize(any),
        hasAudio: !(any.acodec === 'none'),
      });
    }
  }

  const audioSize = audio
    .map((f) => pickSize(f) || 0)
    .sort((a, b) => b - a)[0] || null;

  return {
    platform: platformId,
    id: info.id || null,
    title: (info.title || info.description || '').slice(0, 300) || 'بدون عنوان',
    uploader: info.uploader || info.channel || info.uploader_id || null,
    thumbnail: info.thumbnail || null,
    duration: info.duration || null,
    isLive: !!info.is_live,
    audioSize,
    hasAudioOnly: audio.length > 0 || qualities.length > 0,
    qualities,
  };
}

export async function resolveUrl(url, platformId) {
  const args = [
    '--no-playlist', '--no-warnings', '--no-call-home', '--socket-timeout', '20',
    '-J', ...cookieArgs(platformId), url,
  ];
  const { code, out, err } = await run(YTDLP, args, { timeoutMs: 90_000 });
  if (code !== 0) {
    const e = classifyError(err || out);
    return { ok: false, ...e };
  }
  try {
    const info = JSON.parse(out);
    const shaped = shape(info, platformId);
    if (!shaped.qualities.length) {
      return { ok: false, code: 'gone', message: 'مفيش ملف قابل للتنزيل في الرابط ده.' };
    }
    return { ok: true, media: shaped };
  } catch {
    return { ok: false, code: 'unknown', message: 'مقدرتش أقرا بيانات الرابط.' };
  }
}

// Format selector built from the real options we showed the user.
export function selectorFor(mode, height) {
  if (mode === 'audio') return 'ba/b';
  if (mode === 'muted') return height ? `bv*[height<=${height}]/b[height<=${height}]` : 'bv*/b';
  return height
    ? `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/bv*[height<=${height}]+ba/b[height<=${height}]/b[height<=${height}]`
    : 'bv*+ba/b';
}
