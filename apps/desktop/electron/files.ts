/** Answers lola://app/… from two folders: the web app and the content pack. Without Electron, so that it can be tested in Node. */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', tsv: 'text/plain; charset=utf-8',
  wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2',
};
/** The page is isolated (threads of the speech engines) and can load nothing from anywhere else. */
export const HEADERS: Record<string, string> = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self' data: blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
};
const refuse = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { ...HEADERS, ...headers } });

export async function serveFile(root: string, relative: string, method = 'GET', range: string | null = null): Promise<Response> {
  let name: string;
  try { name = decodeURIComponent(relative); } catch { return refuse(400); }
  // no way out of the folder, and no Windows specials such as "file::$DATA"
  if (/[\0:\\]/.test(name)) return refuse(403);
  const file = path.resolve(root, name);
  if (!file.startsWith(path.resolve(root) + path.sep)) return refuse(403);
  let size: number;
  try {
    const s = await stat(file);
    if (!s.isFile()) return refuse(404);
    size = s.size;
  } catch { return refuse(404); }
  const headers: Record<string, string> = {
    ...HEADERS, 'Content-Type': MIME[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes',
  };
  let start = 0, end = size - 1, status = 200;
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    if (m[1] && m[2]) end = Math.min(Number(m[2]), size - 1);
    if (start > end) return refuse(416, { 'Content-Range': `bytes */${size}` });
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(size === 0 ? 0 : end - start + 1);
  if (method === 'HEAD' || size === 0) return new Response(null, { status, headers });
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream, { status, headers });
}
