package com.lolaspeak.engine.onnx

/** A dense tensor: either int64 or float32 data in row-major order. */
class Tensor private constructor(val shape: LongArray, val longs: LongArray?, val floats: FloatArray?) {
    companion object {
        fun ofLongs(data: LongArray, vararg shape: Long) = Tensor(shape, data, null)
        fun ofFloats(data: FloatArray, vararg shape: Long) = Tensor(shape, null, data)
    }
}

/**
 * One loaded ONNX model. Not thread-safe: callers serialize access.
 * JVM / Android: ONNX Runtime's Java API (OrtOnnxFactory). JS: onnxruntime-web, passed in from TypeScript.
 */
interface OnnxSession : AutoCloseable {
    val inputNames: Set<String>

    /** Runs the model and returns its first output, which must be float32. */
    suspend fun run(inputs: Map<String, Tensor>): Tensor
}

/** Opens a model with full graph optimization and [threads] intra-op threads. */
fun interface OnnxFactory {
    suspend fun open(path: String, threads: Int): OnnxSession
}
