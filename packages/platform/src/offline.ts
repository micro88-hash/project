/** "Download for offline use" of the web version. The service worker (sw.js) answers from the same cache. */
import { contentUrl, contentVersion, loadManifest } from './content.ts';

export const contentCacheName = () => `lola-content-${contentVersion().version}`;
export interface DownloadProgress { files: number; totalFiles: number; bytes: number; totalBytes: number }

export async function offlineStatus(): Promise<DownloadProgress> {
  const [manifest, cached] = await Promise.all([loadManifest(), cachedPaths()]);
  let files = 0, bytes = 0;
  const all = Object.entries(manifest.files);
  for (const [path, f] of all) if (cached.has(new URL(contentUrl(path), location.href).href)) { files++; bytes += f.size; }
  return { files, bytes, totalFiles: all.length, totalBytes: all.reduce((n, [, f]) => n + f.size, 0) };
}
async function cachedPaths(): Promise<Set<string>> {
  if (!(await caches.has(contentCacheName()))) return new Set();
  return new Set((await (await caches.open(contentCacheName())).keys()).map((r) => r.url));
}

/** Downloads what is missing, 6 files at a time. It can be stopped with `signal` and continues later where it stopped. */
export async function downloadContent(onProgress: (p: DownloadProgress) => void, signal: AbortSignal): Promise<void> {
  void navigator.storage.persist?.();
  const [manifest, cached] = await Promise.all([loadManifest(), cachedPaths()]);
  const cache = await caches.open(contentCacheName());
  await cache.add(contentUrl('manifest.json'));
  const all = Object.entries(manifest.files);
  const p: DownloadProgress = { files: 0, bytes: 0, totalFiles: all.length, totalBytes: all.reduce((n, [, f]) => n + f.size, 0) };
  const missing: [string, number][] = [];
  for (const [path, f] of all) {
    if (cached.has(new URL(contentUrl(path), location.href).href)) { p.files++; p.bytes += f.size; } else missing.push([path, f.size]);
  }
  onProgress({ ...p });
  let failure: unknown = null;
  const worker = async () => {
    for (let next = missing.shift(); next && !failure; next = missing.shift()) {
      const [path, size] = next;
      const url = contentUrl(path);
      try {
        for (let attempt = 1; ; attempt++) {
          try {
            const r = await fetch(url, { signal, headers: { 'X-Lola-Download': '1' } });
            if (r.status !== 200) throw new Error(`${path}: HTTP ${r.status}`);
            const body = await r.blob();
            if (body.size !== size) throw new Error(`${path}: incomplete download`);
            await cache.put(url, new Response(body, { headers: r.headers }));
            break;
          } catch (e) { if (signal.aborted || attempt === 3) throw e; }
        }
      } catch (e) { failure = e; return; }
      p.files++; p.bytes += size;
      onProgress({ ...p });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failure && !signal.aborted) throw failure;
}

/** Removes the downloads of older content versions. */
export async function dropOldContent(): Promise<void> {
  if (typeof caches === 'undefined') return;
  for (const name of await caches.keys()) if (name.startsWith('lola-content-') && name !== contentCacheName()) await caches.delete(name);
}
