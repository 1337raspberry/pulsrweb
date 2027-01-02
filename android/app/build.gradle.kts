import javax.inject.Inject
import org.gradle.process.ExecOperations

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** What the app carries of pulsr: its page for a phone, the pictures of its looks and the list of them, out of the repo round this folder. */
@CacheableTask
abstract class CarryPulsr : DefaultTask() {
    @get:Internal abstract val repo: DirectoryProperty
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val sources: ConfigurableFileCollection
    @get:OutputDirectory abstract val carried: DirectoryProperty
    @get:Inject abstract val run: ExecOperations
    @get:Inject abstract val files: FileSystemOperations

    @TaskAction fun carry() {
        val root = repo.get()
        val out = carried.get()
        run.exec {
            workingDir(root)
            commandLine("npm", "run", "phone", "--silent", "--", "--logLevel", "error", "--outDir", out.dir("page").asFile.path)
        }
        files.sync {
            from(root.dir("public/looks"))
            into(out.dir("looks"))
        }
        // The pictures of what a part of a look can be, for the parts that are changed by hand.
        files.sync {
            from(root.dir("public/parts")) { include("line/**", "tint/**", "backdrop/**", "filter/**") }
            into(out.dir("parts"))
        }
        run.exec { commandLine("node", root.file("android/looks.mjs").asFile.path, out.file("looks.json").asFile.path) }
    }
}
// The version is the desktop app's. Android goes by a number that has to grow: 0.4.0-rc2 is 40002, and 0.4.0 itself 40099.
val version = Regex("\"version\": \"([^\"]+)\"").find(providers.fileContents(layout.projectDirectory.file("../../package.json")).asText.get())!!.groupValues[1]
val (major, minor, patch, trial) = Regex("""(\d+)\.(\d+)\.(\d+)(?:-\D*(\d+))?""").matchEntire(version)!!.destructured
val count = ((major.toInt() * 100 + minor.toInt()) * 100 + patch.toInt()) * 100 + (trial.toIntOrNull() ?: 99)

val carryPulsr = tasks.register<CarryPulsr>("carryPulsr") {
    val root = rootDir.parentFile
    repo.set(root)
    sources.from(fileTree(root) {
        include("src/**", "public/audio/**", "public/looks/**", "public/parts/**", "android/looks.mjs", "scripts/ship-licences.mjs", "index.html", "package.json", "package-lock.json", "THIRD_PARTY_LICENSES.txt", "vite.config.js", "vite.phone.config.js")
    })
}
androidComponents { onVariants { it.sources.assets?.addGeneratedSourceDirectory(carryPulsr, CarryPulsr::carried) } }

android {
    namespace = "app.pulsrviz.pulsr"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.pulsrviz.pulsr"
        // Android 10.
        minSdk = 29
        targetSdk = 36
        versionCode = count
        versionName = version
    }
    buildTypes {
        // A name of its own, so that a build for trying things out sits beside a released one.
        debug { applicationIdSuffix = ".debug" }
        release { isMinifyEnabled = true; isShrinkResources = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt")) }
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.06.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.webkit:webkit:1.18.0")
}
