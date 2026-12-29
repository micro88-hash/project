/** onnxruntime-web behind the OnnxFactoryJs interface of the Kotlin engine. */
import type * as Ort from 'onnxruntime-web/wasm';

export interface TensorJs { name: string; dims: number[]; ints: Int32Array | null; floats: Float32Array | null }

/** `load` returns the bytes of a model file. ORT must be configured (wasmPaths, threads) before the first call. */
export function onnxFactory(ort: typeof Ort, load: (path: string) => Promise<Uint8Array>) {
  return {
    async open(path: string, _threads: number) {
      const session = await ort.InferenceSession.create(await load(path), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      return {
        inputNames: [...session.inputNames],
        async run(inputs: TensorJs[]): Promise<TensorJs> {
          const feeds: Record<string, Ort.Tensor> = {};
          for (const t of inputs) {
            feeds[t.name] = t.ints
              ? new ort.Tensor('int64', BigInt64Array.from(t.ints, BigInt), [...t.dims])
              : new ort.Tensor('float32', t.floats!, [...t.dims]);
          }
          const results = await session.run(feeds);
          const out = results[session.outputNames[0]!]!;
          const floats = out.data as Float32Array;
          for (const t of Object.values(feeds)) t.dispose();
          return { name: session.outputNames[0]!, dims: [...out.dims], ints: null, floats };
        },
        close() { void session.release(); },
      };
    },
  };
}
