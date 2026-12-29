/** Calls between the page and a model worker. */
type Handlers = Record<string, (...args: never[]) => unknown>;
type Remote<T extends Handlers> = { [K in keyof T]: (...args: Parameters<T[K]>) => Promise<Awaited<ReturnType<T[K]>>> };

/** A file of the content pack. One lost connection must not end a lesson, so a failed request is made once more. */
export async function contentFile(url: string): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      if (attempt) throw new Error(`${new URL(url).pathname}: ${e instanceof Error ? e.message : String(e)}`);
      await new Promise((done) => setTimeout(done, 700));
    }
  }
}

export function serve(handlers: Handlers): void {
  const scope = self as unknown as DedicatedWorkerGlobalScope;
  scope.onmessage = async (e: MessageEvent<{ id: number; method: string; args: never[] }>) => {
    const { id, method, args } = e.data;
    try {
      const value = await handlers[method]!(...args);
      scope.postMessage({ id, value }, ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : []);
    } catch (error) {
      scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
    }
  };
}

/** A worker that is started on the first call and can be thrown away to free the memory of its models. */
export function remote<T extends Handlers>(start: () => Worker): Remote<T> & { dispose(): void } {
  let worker: Worker | null = null;
  let next = 1;
  const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  const fail = (message: string) => {
    worker?.terminate(); worker = null;
    for (const w of waiting.values()) w.reject(new Error(message));
    waiting.clear();
  };
  const call = (method: string, args: unknown[]) => new Promise<never>((resolve, reject) => {
    if (!worker) {
      worker = start();
      worker.onmessage = (e: MessageEvent<{ id: number; value?: unknown; error?: string }>) => {
        const w = waiting.get(e.data.id);
        waiting.delete(e.data.id);
        if (e.data.error !== undefined) w?.reject(new Error(e.data.error)); else w?.resolve(e.data.value as never);
      };
      worker.onerror = (e) => fail(e.message || 'The speech engine stopped');
    }
    waiting.set(next, { resolve, reject });
    worker.postMessage({ id: next++, method, args });
  });
  return new Proxy({} as Remote<T> & { dispose(): void }, {
    get: (_t, name) => name === 'dispose' ? () => { if (!waiting.size) fail('disposed'); }
      : name === 'then' ? undefined : (...args: unknown[]) => call(String(name), args),
  });
}
