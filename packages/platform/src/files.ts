/** The learner's recordings: WAV files on the origin private file system, under the paths Android uses. */
const ROOT = 'recordings';

async function folder(path: string[], create: boolean): Promise<FileSystemDirectoryHandle> {
  let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(ROOT, { create });
  for (const name of path) dir = await dir.getDirectoryHandle(name, { create });
  return dir;
}
const split = (path: string) => { const parts = path.replace(/^.*?recordings\//, '').split('/'); return { name: parts.pop()!, parts }; };

/** Saves `bytes` and returns the path to store in the database, e.g. recordings/audio-files/local/phrase_12.wav. */
export async function saveRecording(path: string, bytes: Uint8Array): Promise<string> {
  const { name, parts } = split(path);
  const file = await (await folder(parts, true)).getFileHandle(name, { create: true });
  const out = await file.createWritable();
  await out.write(bytes as unknown as BufferSource);
  await out.close();
  return `${ROOT}/${[...parts, name].join('/')}`;
}

/** Null when there is no such file: a recording made on another device is not part of a backup. */
export async function readRecording(path: string | null | undefined): Promise<Uint8Array | null> {
  if (!path || path.startsWith('http')) return null;
  try {
    const { name, parts } = split(path);
    const file = await (await folder(parts, false)).getFileHandle(name);
    return new Uint8Array(await (await file.getFile()).arrayBuffer());
  } catch { return null; }
}

export async function deleteRecordings(): Promise<void> {
  try { await (await navigator.storage.getDirectory()).removeEntry(ROOT, { recursive: true }); } catch { /* none */ }
}
