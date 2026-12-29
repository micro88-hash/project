package com.lolaspeak.engine.onnx

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.nio.FloatBuffer
import java.nio.LongBuffer

/** ONNX Runtime's Java API (onnxruntime-android in the app, the desktop jar in the unit tests). */
object OrtOnnxFactory : OnnxFactory {
    override suspend fun open(path: String, threads: Int): OnnxSession {
        val env = OrtEnvironment.getEnvironment()
        val options = OrtSession.SessionOptions().apply {
            setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
            setIntraOpNumThreads(threads)
            setInterOpNumThreads(1)
        }
        return JvmOnnxSession(env, env.createSession(path, options))
    }
}

private class JvmOnnxSession(private val env: OrtEnvironment, private val session: OrtSession) : OnnxSession {
    override val inputNames: Set<String> = session.inputNames

    override suspend fun run(inputs: Map<String, Tensor>): Tensor {
        val tensors = HashMap<String, OnnxTensor>()
        try {
            for ((name, t) in inputs) {
                tensors[name] = when {
                    t.longs != null -> OnnxTensor.createTensor(env, LongBuffer.wrap(t.longs), t.shape)
                    else -> OnnxTensor.createTensor(env, FloatBuffer.wrap(t.floats!!), t.shape)
                }
            }
            session.run(tensors).use { result ->
                val out = result.get(0) as OnnxTensor
                val buffer = out.floatBuffer
                val data = FloatArray(buffer.remaining()).also { buffer.get(it) }
                return Tensor.ofFloats(data, *out.info.shape)
            }
        } finally {
            tensors.values.forEach { it.close() }
        }
    }

    override fun close() = session.close()
}
