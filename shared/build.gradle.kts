// Tutor engine + pronunciation / speech core: the Kotlin code of the Android app, compiled to JavaScript (`syncWeb`).
// The JVM target is the reference: jvmTest runs the code as Android does, and the web tests compare with its results.
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    jvm {
        compilerOptions { jvmTarget.set(JvmTarget.JVM_11) }   // as the Android app
    }
    js(IR) {
        outputModuleName.set("lola-shared")
        nodejs()                                              // no browser() target: no webpack / karma
        binaries.library()
        useEsModules()
        generateTypeScriptDefinitions()
        compilerOptions { target.set("es2015") }
    }
    compilerOptions { freeCompilerArgs.add("-Xexpect-actual-classes") }

    sourceSets {
        commonMain.dependencies {
            implementation(libs.kotlinx.serialization.json)
            implementation(libs.kotlinx.coroutines.core)
        }
        jvmMain.dependencies {
            // the version of the Android app (onnxruntime-android has the same classes)
            compileOnly(libs.onnxruntime)
        }
        jvmTest.dependencies {
            implementation(libs.junit)
            implementation(libs.onnxruntime)
            runtimeOnly(libs.sqlite.jdbc)                     // the tutor content of the database
        }
    }
}

tasks.named<Test>("jvmTest") {
    // the models and the DB of the content pack
    systemProperty("lola.content", rootProject.file("content-dist").absolutePath)
    systemProperty("lola.parity", rootProject.file("tests/parity").absolutePath)
    maxHeapSize = "2g"
    environment("LOLA_PARITY_UPDATE", providers.environmentVariable("LOLA_PARITY_UPDATE").getOrElse(""))
    testLogging { showStandardStreams = true }
}

// Offline: use the installed Node.js, never download Node or Yarn.
// The plugin is applied to this project and to the root project (:kotlinNodeJsSetup), so both need the setting.
listOf(project, rootProject).forEach { p ->
    p.plugins.withType<org.jetbrains.kotlin.gradle.targets.js.nodejs.NodeJsPlugin> {
        p.the<org.jetbrains.kotlin.gradle.targets.js.nodejs.NodeJsEnvSpec>().download.set(false)
    }
}
rootProject.plugins.withType<org.jetbrains.kotlin.gradle.targets.js.yarn.YarnPlugin> {
    rootProject.the<org.jetbrains.kotlin.gradle.targets.js.yarn.YarnRootEnvSpec>().download.set(false)
}

// The library has no npm dependencies, so Yarn has nothing to install, and the step needs a network.
rootProject.tasks.matching { it.name == "kotlinNpmInstall" || it.name == "kotlinStoreYarnLock" }.configureEach { enabled = false }

// Copies the compiled ES modules (+ .d.ts) into the web workspace.
tasks.register<Sync>("syncWeb") {
    from(tasks.named("jsProductionLibraryCompileSync"))
    into(rootProject.file("packages/shared-kt/dist"))
}
