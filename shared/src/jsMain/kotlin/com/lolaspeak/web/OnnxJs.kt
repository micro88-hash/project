@file:OptIn(ExperimentalJsExport::class)

package com.lolaspeak.web

import com.lolaspeak.engine.onnx.OnnxFactory
import com.lolaspeak.engine.onnx.OnnxSession
import com.lolaspeak.engine.onnx.Tensor
import kotlin.js.Promise
import kotlinx.coroutines.await
import org.khronos.webgl.Float32Array
import org.khronos.webgl.Int32Array

/** A tensor crossing the JS border: exactly one of `ints` (int64 model input) / `floats` is set. */
@JsExport
external interface TensorJs {
    val name: String
    val dims: Array<Int>
    val ints: Int32Array?
    val floats: Float32Array?
}

/** A loaded onnxruntime-web session, implemented in TypeScript. `run` returns the first output (float32). */
@JsExport
external interface OnnxSessionJs {
    val inputNames: Array<String>
    fun run(inputs: Array<TensorJs>): Promise<TensorJs>
    fun close()
}

@JsExport
external interface OnnxFactoryJs {
    fun open(path: String, threads: Int): Promise<OnnxSessionJs>
}

internal class JsOnnxFactory(private val factory: OnnxFactoryJs) : OnnxFactory {
    override suspend fun open(path: String, threads: Int): OnnxSession = Session(factory.open(path, threads).await())

    private class Session(private val js: OnnxSessionJs) : OnnxSession {
        override val inputNames: Set<String> = js.inputNames.toSet()

        override suspend fun run(inputs: Map<String, Tensor>): Tensor {
            val out = js.run(inputs.map { (name, t) -> tensor(name, t) }.toTypedArray()).await()
            val shape = LongArray(out.dims.size) { out.dims[it].toLong() }
            return Tensor.ofFloats(out.floats!!.unsafeCast<FloatArray>(), *shape)
        }

        override fun close() = js.close()

        // token ids and lengths fit in 32 bits; TypeScript widens them to int64
        private fun tensor(name: String, t: Tensor): TensorJs {
            val o = js("({})")
            o.name = name
            o.dims = Array(t.shape.size) { t.shape[it].toInt() }
            o.ints = t.longs?.let { l -> IntArray(l.size) { l[it].toInt() } }
            o.floats = t.floats
            return o.unsafeCast<TensorJs>()
        }
    }
}
