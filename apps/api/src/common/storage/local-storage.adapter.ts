import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { StorageAdapter, StoredResource } from "./storage.interface";

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly root: string) {}

  async save(key: string, content: Buffer, mediaType: string): Promise<StoredResource> {
    const absolutePath = resolve(this.root, key);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, content);
    return { key, absolutePath, mediaType };
  }

  async open(key: string): Promise<Buffer> {
    return readFile(resolve(this.root, key));
  }

  async delete(key: string): Promise<void> {
    await unlink(resolve(this.root, key));
  }
}
