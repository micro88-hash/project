/** The content pack, served next to the app under /content/ (web server, or the lola:// protocol of the PC version). */
export interface ContentVersion { version: string; dbVersion: number; totalSize: number; count: number }
export interface Manifest { version: string; files: Record<string, { size: number; sha256: string }> }

const BASE = '/content/';
const ASSET = 'file:///android_asset/';
let current: ContentVersion | null = null;

/** Reads the version of the pack. Call it once before contentUrl(). */
export async function loadContentVersion(): Promise<ContentVersion> {
  const r = await fetch(`${BASE}version.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`The content pack was not found (HTTP ${r.status})`);
  void keepVersion(r.clone());
  return (current = await r.json() as ContentVersion);
}
/** For a start without a network (sw.js). The page does this, because the service worker does not see the very first start. */
async function keepVersion(r: Response): Promise<void> {
  if (typeof caches === 'undefined' || !location.protocol.startsWith('http')) return; // the PC version needs no copy
  try { await (await caches.open('lola-version')).put(`${BASE}version.json`, r); } catch (e) { console.error('No offline start', e); }
}
export function contentVersion(): ContentVersion {
  if (!current) throw new Error('loadContentVersion() was not called');
  return current;
}
export async function loadManifest(): Promise<Manifest> {
  const r = await fetch(contentUrl('manifest.json'));
  if (!r.ok) throw new Error(`The content list was not found (HTTP ${r.status})`);
  return await r.json() as Manifest;
}

/** The version in the URL keeps old pictures and sounds from surviving a content update. */
export function contentUrl(path: string): string {
  return `${BASE}${path.split('/').map(encodeURIComponent).join('/')}?v=${contentVersion().version}`;
}

/** URL of a media value of the database. Null = no local file: an http(s) address there is never requested. */
export function resolveMedia(value: string | null | undefined): string | null {
  if (!value?.startsWith(ASSET)) return null;
  let path = value.slice(ASSET.length);
  try { path = decodeURIComponent(path); } catch { /* a plain % in the name */ }
  return contentUrl(path);
}
