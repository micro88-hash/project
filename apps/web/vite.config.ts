import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import sirv from 'sirv';
import { defineConfig, type Plugin } from 'vite';

// SharedArrayBuffer (threads of the model engines) needs a cross-origin isolated page
const isolation = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
const contentDir = resolve(import.meta.dirname, process.env.LOLA_CONTENT_DIR ?? '../../content-dist');

/** The server with the accounts (apps/api). The page asks its own address, the web server passes it on. */
const proxy = { '/api': process.env.LOLA_API_URL ?? 'http://127.0.0.1:3001' };

/** Serves the content pack at /content with Range support. It is never copied into dist. */
const content = (): Plugin => {
  const serve = sirv(contentDir, { dev: true, setHeaders: (res) => { for (const [k, v] of Object.entries(isolation)) res.setHeader(k, v); } });
  return {
    name: 'lola-content',
    configureServer(server) { server.middlewares.use('/content', serve); },
    configurePreviewServer(server) { server.middlewares.use('/content', serve); },
  };
};

/** Writes the list of the app's own files into sw.js, so that the app starts without a network. The front page of the site is not one of them. */
const precache = (): Plugin => ({
  name: 'lola-precache',
  apply: 'build',
  closeBundle() {
    const dist = resolve(import.meta.dirname, 'dist');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
    const files = walk(dist).filter((f) => !f.endsWith('sw.js') && !f.endsWith('.map') && !f.startsWith(join(dist, 'landing'))).sort();
    const hash = createHash('sha256');
    for (const f of files) hash.update(relative(dist, f)).update(readFileSync(f));
    const urls = files.map((f) => '/' + relative(dist, f).replaceAll('\\', '/')).map((u) => (u === '/index.html' ? '/' : u));
    const sw = join(dist, 'sw.js');
    writeFileSync(sw, readFileSync(sw, 'utf8').replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("['__FILES__']", JSON.stringify(urls)));
  },
});

const { version } = JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')) as { version: string };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), content(), precache()],
  server: { headers: isolation, port: 5173, strictPort: true, proxy, fs: { allow: ['../..'] } },
  preview: { headers: isolation, port: 4173, strictPort: true, proxy },
  worker: { format: 'es' },
  // a script inside a data: address is not allowed by the content security policy
  build: { target: 'es2023', chunkSizeWarningLimit: 2000, assetsInlineLimit: (file) => (/\.m?js$/.test(file) ? false : undefined) },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm', 'onnxruntime-web'] },
});
