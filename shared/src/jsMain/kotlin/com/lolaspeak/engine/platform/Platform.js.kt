package com.lolaspeak.engine.platform

/** Small files (vocabularies, vector cache) in memory: TypeScript puts them here with [put] before the engine starts. */
actual object Platform {
    private val files = HashMap<String, ByteArray>()

    fun put(path: String, bytes: ByteArray) { files[path] = bytes }
    fun remove(path: String) { files.remove(path) }

    actual fun readText(path: String): String = files[path]?.decodeToString() ?: error("file not loaded: $path")
    actual fun readBytes(path: String): ByteArray? = files[path]
    actual fun writeBytes(path: String, bytes: ByteArray): Boolean { files[path] = bytes; return true }
    actual fun exists(path: String): Boolean = path in files
    actual fun millis(): Long = kotlin.js.Date.now().toLong()
}
