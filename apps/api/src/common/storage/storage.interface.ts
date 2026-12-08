export interface StoredResource {
  key: string;
  absolutePath: string;
  mediaType: string;
}

export interface StorageAdapter {
  save(key: string, content: Buffer, mediaType: string): Promise<StoredResource>;
  open(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}
