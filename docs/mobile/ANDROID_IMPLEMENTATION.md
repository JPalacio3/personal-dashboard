# Android App KMM: Guía de implementación

> **Audiencia**: agente con capacidades equivalentes a Claude Code trabajando en un Android Studio vacío.
> **Prerrequisito crítico**: `docs/mobile/BACKEND_IMPLEMENTATION.md` debe estar completamente desplegado (Fase 6 validada contra producción). Sin backend móvil operativo, esta guía no tiene sentido.
> **Idioma del documento**: español. Código, config, commits: inglés.

---

## Pre-requisitos del entorno

Antes de empezar, verifica (en este orden):

1. **Android Studio Ladybug 2024.2.1 o superior** instalado.
   - Menú: `Help > About` debe mostrar `Ladybug | 2024.2.1` o superior.
2. **JDK 21** configurado en el proyecto.
   - `File > Project Structure > SDK Location > Gradle Settings > Gradle JDK` → apunta a JDK 21.
   - Verificar: `java -version` en terminal devuelve `openjdk 21.x.x` o similar.
3. **Android SDK API 34 y 35** descargados.
   - `Tools > SDK Manager > SDK Platforms` → marca "Android 14.0 (API 34)" y "Android 15.0 (API 35)".
   - `SDK Tools` → marca "Android SDK Build-Tools 35", "Android SDK Command-line Tools", "Android Emulator".
4. **Plugin Kotlin Multiplatform habilitado**.
   - `File > Settings > Plugins > Marketplace` → busca "Kotlin Multiplatform" y "Kotlin Multiplatform Mobile". Instala ambos.
5. **Emulador configurado**: Pixel 7 API 34 (Google Play image).
   - `Tools > Device Manager > Create Virtual Device > Pixel 7 > Android 14 (API 34) "Google Play"`.
   - Alternativa: dispositivo físico con "Opciones de desarrollador > Depuración USB" activada.
6. **Backend de Fase 6 desplegado** y accesible.
   - `curl -sf https://dashboard.malacaran8n.uk/api/health` devuelve `200`.
   - `curl -sf -X POST https://dashboard.malacaran8n.uk/api/mobile/auth/login -H "Content-Type: application/json" -d '{"email":"luis.miguel.badface@gmail.com","password":"<PASSWORD>","deviceId":"test-curl","deviceName":"curl-test","platform":"web"}'` devuelve `accessToken` y `refreshToken`.
7. **Cuenta de prueba** en el dashboard: usa la cuenta del usuario (`luis.miguel.badface@gmail.com`) para pruebas E2E.
8. **Git**: el directorio del proyecto móvil vivirá dentro del mismo repo para monorepo simple (`/home/badfaceserverlap/personal-dashboard/mobile/`). Branch nueva: `feature/mobile-android-app`.

   ```bash
   cd /home/badfaceserverlap/personal-dashboard
   git checkout main && git pull
   git checkout -b feature/mobile-android-app
   ```

9. **Variables de entorno para firma** (solo en Fase 10, anótalas desde ya en tu gestor de contraseñas):
   - `DASHBOARD_KEYSTORE_PATH`
   - `DASHBOARD_KEYSTORE_PASSWORD`
   - `DASHBOARD_KEY_ALIAS`
   - `DASHBOARD_KEY_PASSWORD`

---

## Tabla de fases

| Fase | Objetivo | Duración estimada |
|------|----------|-------------------|
| 0 | Crear proyecto KMM en Android Studio | 1 h |
| 1 | Configurar Gradle y dependencias | 2 h |
| 2 | Esquema SQLDelight completo | 3–4 h |
| 3 | Capa de red (Ktor) | 2–3 h |
| 4 | Auth + almacenamiento de tokens | 2–3 h |
| 5 | Motor de sincronización | 4–6 h |
| 6 | Repositorios + DI con Koin | 2–3 h |
| 7 | UI Compose: Auth + Navegación + Tema | 2–3 h |
| 8 | UI Compose: 4 módulos MVP | 4 semanas |
| 9 | WorkManager + Biometric + polish | 1 semana |
| 10 | Distribución (keystore + Play Console) | 1 semana |

---

## Fase 0: Crear proyecto en Android Studio (1 h)

### Objetivo

Crear un proyecto KMM (Kotlin Multiplatform Mobile) con `shared/`, `androidApp/`, `iosApp/` y verificar que compila vacío.

### Configuración exacta al crear proyecto

1. `File > New > New Project...`
2. Seleccionar plantilla: **"Kotlin Multiplatform App"** (pestaña "Kotlin Multiplatform" en la lista lateral).
3. Siguiente pantalla, configurar:

   | Campo | Valor |
   |-------|-------|
   | **Name** | `PersonalDashboard` |
   | **Package name** | `uk.malacaran8n.dashboard` |
   | **Save location** | `/home/badfaceserverlap/personal-dashboard/mobile` |
   | **Android min SDK** | `26` (Android 8.0 Oreo) |
   | **iOS language** | `Swift` (aunque no lo usemos aún) |
   | **Share UI** | **NO** (Compose solo en androidApp por ahora) |

4. `Finish`. Android Studio descargará dependencias (~5 min la primera vez).

### Estructura generada esperada

```text
/home/badfaceserverlap/personal-dashboard/mobile/
├── .gitignore
├── build.gradle.kts
├── settings.gradle.kts
├── gradle.properties
├── gradle/
│   ├── wrapper/
│   └── libs.versions.toml          (puede no existir — lo crearemos en Fase 1)
├── shared/
│   ├── build.gradle.kts
│   └── src/
│       ├── commonMain/kotlin/...
│       ├── androidMain/kotlin/...
│       └── iosMain/kotlin/...
├── androidApp/
│   ├── build.gradle.kts
│   └── src/main/
│       ├── AndroidManifest.xml
│       └── java/uk/malacaran8n/dashboard/...
└── iosApp/                         (conservar pero ignorar hasta futuro)
```

### Ajustar `.gitignore` del monorepo

Agregar al final de `/home/badfaceserverlap/personal-dashboard/.gitignore`:

```text
# Android / KMM
mobile/.gradle/
mobile/build/
mobile/*/build/
mobile/.idea/
mobile/local.properties
mobile/captures/
mobile/.externalNativeBuild/
mobile/.cxx/
mobile/iosApp/Pods/
mobile/iosApp/build/
mobile/**/keystore.properties
mobile/**/*.jks
mobile/**/*.keystore
```

### Crear `local.properties` (no commiteable)

```bash
cat > /home/badfaceserverlap/personal-dashboard/mobile/local.properties <<'EOF'
sdk.dir=/home/badfaceserverlap/Android/Sdk
EOF
```

Ajusta el path si tu SDK está en otra ubicación: `echo $ANDROID_HOME` o `ls ~/Android/Sdk`.

### Validación Fase 0

Ejecutar desde `/home/badfaceserverlap/personal-dashboard/mobile/`:

```bash
./gradlew --version                        # Gradle 8.x + JDK 21
./gradlew :androidApp:assembleDebug        # Genera APK debug sin errores
ls androidApp/build/outputs/apk/debug/     # androidApp-debug.apk presente
```

Checklist:

- [ ] Android Studio abre el proyecto sin errores rojos en el árbol.
- [ ] `File > Sync Project with Gradle Files` completa sin errores.
- [ ] `./gradlew :androidApp:assembleDebug` termina con `BUILD SUCCESSFUL`.
- [ ] El APK generado se instala en el emulador (`./gradlew :androidApp:installDebug`) y muestra la pantalla "Hello Android".
- [ ] `git status` no lista `local.properties`, `.gradle/` ni `build/`.

---

## Fase 1: Configuración Gradle y dependencias (2 h)

### Objetivo

Dejar listo el catálogo de versiones, plugins, y dependencias para shared + androidApp. Todo lo que se use después se declara aquí.

### `gradle/libs.versions.toml`

Crear (o reemplazar) con:

```toml
[versions]
# Core
kotlin = "2.1.0"
agp = "8.7.3"
compose-multiplatform = "1.7.1"
compose-bom = "2025.01.01"
compose-compiler = "1.5.15"
coroutines = "1.9.0"
serialization = "1.7.3"
datetime = "0.6.1"

# Android
android-min-sdk = "26"
android-target-sdk = "35"
android-compile-sdk = "35"
activity-compose = "1.9.3"
lifecycle = "2.8.7"
navigation-compose = "2.8.5"
work-runtime = "2.10.0"
security-crypto = "1.1.0-alpha06"
biometric = "1.2.0-alpha05"

# Networking
ktor = "3.0.3"

# Local DB
sqldelight = "2.0.2"

# DI
koin = "4.0.0"
koin-compose = "4.0.0"

# Settings
multiplatform-settings = "1.3.0"

# Testing
kotest = "5.9.1"
turbine = "1.2.0"

[libraries]
# Kotlin stdlib
kotlinx-coroutines-core = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-core", version.ref = "coroutines" }
kotlinx-coroutines-android = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-serialization-json = { module = "org.jetbrains.kotlinx:kotlinx-serialization-json", version.ref = "serialization" }
kotlinx-datetime = { module = "org.jetbrains.kotlinx:kotlinx-datetime", version.ref = "datetime" }

# Ktor (common)
ktor-client-core = { module = "io.ktor:ktor-client-core", version.ref = "ktor" }
ktor-client-content-negotiation = { module = "io.ktor:ktor-client-content-negotiation", version.ref = "ktor" }
ktor-client-auth = { module = "io.ktor:ktor-client-auth", version.ref = "ktor" }
ktor-client-logging = { module = "io.ktor:ktor-client-logging", version.ref = "ktor" }
ktor-serialization-kotlinx-json = { module = "io.ktor:ktor-serialization-kotlinx-json", version.ref = "ktor" }

# Ktor (platform engines)
ktor-client-okhttp = { module = "io.ktor:ktor-client-okhttp", version.ref = "ktor" }
ktor-client-darwin = { module = "io.ktor:ktor-client-darwin", version.ref = "ktor" }
ktor-client-mock = { module = "io.ktor:ktor-client-mock", version.ref = "ktor" }

# SQLDelight
sqldelight-runtime = { module = "app.cash.sqldelight:runtime", version.ref = "sqldelight" }
sqldelight-coroutines = { module = "app.cash.sqldelight:coroutines-extensions", version.ref = "sqldelight" }
sqldelight-android-driver = { module = "app.cash.sqldelight:android-driver", version.ref = "sqldelight" }
sqldelight-native-driver = { module = "app.cash.sqldelight:native-driver", version.ref = "sqldelight" }
sqldelight-sqlite-driver = { module = "app.cash.sqldelight:sqlite-driver", version.ref = "sqldelight" }
sqldelight-primitive-adapters = { module = "app.cash.sqldelight:primitive-adapters", version.ref = "sqldelight" }

# Koin
koin-core = { module = "io.insert-koin:koin-core", version.ref = "koin" }
koin-android = { module = "io.insert-koin:koin-android", version.ref = "koin" }
koin-androidx-compose = { module = "io.insert-koin:koin-androidx-compose", version.ref = "koin-compose" }
koin-androidx-workmanager = { module = "io.insert-koin:koin-androidx-workmanager", version.ref = "koin" }

# Multiplatform Settings
multiplatform-settings = { module = "com.russhwolf:multiplatform-settings", version.ref = "multiplatform-settings" }
multiplatform-settings-no-arg = { module = "com.russhwolf:multiplatform-settings-no-arg", version.ref = "multiplatform-settings" }
multiplatform-settings-coroutines = { module = "com.russhwolf:multiplatform-settings-coroutines", version.ref = "multiplatform-settings" }

# Android
androidx-activity-compose = { module = "androidx.activity:activity-compose", version.ref = "activity-compose" }
androidx-lifecycle-viewmodel-compose = { module = "androidx.lifecycle:lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { module = "androidx.lifecycle:lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-navigation-compose = { module = "androidx.navigation:navigation-compose", version.ref = "navigation-compose" }
androidx-work-runtime-ktx = { module = "androidx.work:work-runtime-ktx", version.ref = "work-runtime" }
androidx-security-crypto = { module = "androidx.security:security-crypto", version.ref = "security-crypto" }
androidx-biometric = { module = "androidx.biometric:biometric", version.ref = "biometric" }

# Compose BOM
androidx-compose-bom = { module = "androidx.compose:compose-bom", version.ref = "compose-bom" }
androidx-compose-ui = { module = "androidx.compose.ui:ui" }
androidx-compose-ui-tooling = { module = "androidx.compose.ui:ui-tooling" }
androidx-compose-ui-tooling-preview = { module = "androidx.compose.ui:ui-tooling-preview" }
androidx-compose-material3 = { module = "androidx.compose.material3:material3" }
androidx-compose-material-icons = { module = "androidx.compose.material:material-icons-extended" }

# Testing
kotlin-test = { module = "org.jetbrains.kotlin:kotlin-test", version.ref = "kotlin" }
kotest-assertions-core = { module = "io.kotest:kotest-assertions-core", version.ref = "kotest" }
turbine = { module = "app.cash.turbine:turbine", version.ref = "turbine" }

[plugins]
kotlin-multiplatform = { id = "org.jetbrains.kotlin.multiplatform", version.ref = "kotlin" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
sqldelight = { id = "app.cash.sqldelight", version.ref = "sqldelight" }
```

### `settings.gradle.kts` (raíz de `mobile/`)

```kotlin
pluginManagement {
    repositories {
        gradlePluginPortal()
        google()
        mavenCentral()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "PersonalDashboard"
include(":shared", ":androidApp")
```

### `build.gradle.kts` (raíz de `mobile/`)

```kotlin
plugins {
    alias(libs.plugins.kotlin-multiplatform) apply false
    alias(libs.plugins.kotlin-android) apply false
    alias(libs.plugins.kotlin-serialization) apply false
    alias(libs.plugins.kotlin-compose) apply false
    alias(libs.plugins.android-application) apply false
    alias(libs.plugins.android-library) apply false
    alias(libs.plugins.sqldelight) apply false
}
```

### `shared/build.gradle.kts`

```kotlin
plugins {
    alias(libs.plugins.kotlin-multiplatform)
    alias(libs.plugins.android-library)
    alias(libs.plugins.kotlin-serialization)
    alias(libs.plugins.sqldelight)
}

kotlin {
    androidTarget {
        compilations.all {
            kotlinOptions { jvmTarget = "21" }
        }
    }
    listOf(iosX64(), iosArm64(), iosSimulatorArm64()).forEach {
        it.binaries.framework {
            baseName = "shared"
            isStatic = true
        }
    }

    sourceSets {
        commonMain.dependencies {
            implementation(libs.kotlinx.coroutines.core)
            implementation(libs.kotlinx.serialization.json)
            implementation(libs.kotlinx.datetime)

            implementation(libs.ktor.client.core)
            implementation(libs.ktor.client.content.negotiation)
            implementation(libs.ktor.client.auth)
            implementation(libs.ktor.client.logging)
            implementation(libs.ktor.serialization.kotlinx.json)

            implementation(libs.sqldelight.runtime)
            implementation(libs.sqldelight.coroutines)
            implementation(libs.sqldelight.primitive.adapters)

            implementation(libs.koin.core)

            implementation(libs.multiplatform.settings)
            implementation(libs.multiplatform.settings.coroutines)
        }
        commonTest.dependencies {
            implementation(libs.kotlin.test)
            implementation(libs.kotest.assertions.core)
            implementation(libs.turbine)
            implementation(libs.ktor.client.mock)
            implementation(libs.sqldelight.sqlite.driver)
            implementation(libs.kotlinx.coroutines.core)
        }
        androidMain.dependencies {
            implementation(libs.ktor.client.okhttp)
            implementation(libs.sqldelight.android.driver)
            implementation(libs.koin.android)
            implementation(libs.androidx.security.crypto)
        }
        iosMain.dependencies {
            implementation(libs.ktor.client.darwin)
            implementation(libs.sqldelight.native.driver)
        }
    }
}

android {
    namespace = "uk.malacaran8n.dashboard.shared"
    compileSdk = libs.versions.android.compile.sdk.get().toInt()
    defaultConfig {
        minSdk = libs.versions.android.min.sdk.get().toInt()
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

sqldelight {
    databases {
        create("DashboardDatabase") {
            packageName.set("uk.malacaran8n.dashboard.db")
            schemaOutputDirectory.set(file("src/commonMain/sqldelight/databases"))
            verifyMigrations.set(true)
        }
    }
}
```

### `androidApp/build.gradle.kts`

```kotlin
plugins {
    alias(libs.plugins.android-application)
    alias(libs.plugins.kotlin-android)
    alias(libs.plugins.kotlin-serialization)
    alias(libs.plugins.kotlin-compose)
}

android {
    namespace = "uk.malacaran8n.dashboard"
    compileSdk = libs.versions.android.compile.sdk.get().toInt()

    defaultConfig {
        applicationId = "uk.malacaran8n.dashboard"
        minSdk = libs.versions.android.min.sdk.get().toInt()
        targetSdk = libs.versions.android.target.sdk.get().toInt()
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            storeFile = System.getenv("DASHBOARD_KEYSTORE_PATH")?.let { file(it) }
            storePassword = System.getenv("DASHBOARD_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("DASHBOARD_KEY_ALIAS")
            keyPassword = System.getenv("DASHBOARD_KEY_PASSWORD")
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            buildConfigField("String", "BASE_URL", "\"http://10.0.2.2:3000\"")
            isMinifyEnabled = false
        }
        release {
            buildConfigField("String", "BASE_URL", "\"https://dashboard.malacaran8n.uk\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    kotlinOptions { jvmTarget = "21" }
}

dependencies {
    implementation(project(":shared"))

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.biometric)

    implementation(libs.kotlinx.coroutines.android)

    implementation(libs.koin.android)
    implementation(libs.koin.androidx.compose)
    implementation(libs.koin.androidx.workmanager)

    implementation(libs.multiplatform.settings.no.arg)
}
```

### `gradle.properties`

```properties
org.gradle.jvmargs=-Xmx4g -Dfile.encoding=UTF-8
org.gradle.parallel=true
org.gradle.caching=true
org.gradle.configuration-cache=true
kotlin.code.style=official
kotlin.mpp.androidSourceSetLayoutVersion=2
kotlin.mpp.enableCInteropCommonization=true
kotlin.native.ignoreDisabledTargets=true
android.useAndroidX=true
android.nonTransitiveRClass=true
```

### Validación Fase 1

```bash
cd /home/badfaceserverlap/personal-dashboard/mobile
./gradlew clean
./gradlew :shared:assembleDebug
./gradlew :androidApp:assembleDebug
./gradlew :androidApp:installDebug
```

Checklist:

- [ ] `./gradlew clean` termina sin warnings de plugins no resueltos.
- [ ] `./gradlew :shared:assembleDebug` → `BUILD SUCCESSFUL`.
- [ ] `./gradlew :androidApp:assembleDebug` → `BUILD SUCCESSFUL`.
- [ ] APK firmado con debug keystore se instala y abre en el emulador.
- [ ] `./gradlew :shared:dependencies` muestra Ktor 3.0.3, SQLDelight 2.0.2, Koin 4.0.0.

---

## Fase 2: SQLDelight — esquema completo (3–4 h)

### Objetivo

Definir las tablas locales SQLite (espejo de las 15 entidades sincronizables del backend + tablas de infraestructura de sync) con el patrón estándar de 7 columnas de sync.

### Patrón estándar de columnas de sync (cada entidad sincronizable)

Toda tabla sincronizable incluye estas columnas al final:

```sql
id TEXT NOT NULL PRIMARY KEY,                -- UUID local (generado por cliente)
server_id TEXT,                              -- cuid del backend, NULL hasta que hace push exitoso
updated_at INTEGER NOT NULL,                 -- epoch millis local
server_updated_at INTEGER,                   -- epoch millis del backend tras último sync
sync_state TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'synced' | 'conflict' | 'error'
deleted_at INTEGER,                          -- tombstone local (epoch millis)
conflict_data TEXT                           -- JSON con serverVersion si sync_state = 'conflict'
```

### Archivos `.sq` a crear

Ruta base: `shared/src/commonMain/sqldelight/uk/malacaran8n/dashboard/db/`

| Archivo | Entidad backend | Scope |
|---------|-----------------|-------|
| `Workouts.sq` | Workout | userId |
| `Exercises.sq` | Exercise | userId |
| `ExerciseSets.sq` | ExerciseSet | userId (via workout) |
| `WorkoutProgress.sq` | WorkoutProgress | userId |
| `CardioSessions.sq` | CardioSession | userId |
| `Meals.sq` | Meal | userId |
| `FoodItems.sq` | FoodItem | userId |
| `NutritionGoals.sq` | NutritionGoal | userId |
| `FinancialAccounts.sq` | FinancialAccount | userId |
| `CreditCards.sq` | CreditCard | userId |
| `Transactions.sq` | Transaction | userId |
| `Budgets.sq` | Budget | userId |
| `FamilyMembers.sq` | FamilyMember | userId |
| `TimeLogs.sq` | TimeLog | userId |
| `Events.sq` | Event | userId |
| `Reminders.sq` | Reminder | userId |
| `Catalog.sq` | CatalogItem | read-only (incluye globales + userId) |
| `SyncDevice.sq` | (local only) | perfil del dispositivo |
| `SyncCursors.sq` | (local only) | cursor `since` por entidad |
| `SyncQueue.sq` | (local only) | operaciones pendientes de push |

### Ejemplo: `Workouts.sq`

```sql
CREATE TABLE workout (
    id TEXT NOT NULL PRIMARY KEY,
    user_id TEXT NOT NULL,
    date INTEGER NOT NULL,
    name TEXT NOT NULL,
    notes TEXT,
    duration_minutes INTEGER,
    -- sync columns
    server_id TEXT,
    updated_at INTEGER NOT NULL,
    server_updated_at INTEGER,
    sync_state TEXT NOT NULL DEFAULT 'pending',
    deleted_at INTEGER,
    conflict_data TEXT
);

CREATE INDEX workout_user_active ON workout(user_id) WHERE deleted_at IS NULL;
CREATE INDEX workout_sync_state ON workout(sync_state);
CREATE INDEX workout_server_id ON workout(server_id);

selectAllActive:
SELECT * FROM workout
WHERE user_id = :userId AND deleted_at IS NULL
ORDER BY date DESC;

selectById:
SELECT * FROM workout WHERE id = :id;

selectByServerId:
SELECT * FROM workout WHERE server_id = :serverId;

selectPending:
SELECT * FROM workout WHERE sync_state = 'pending' ORDER BY updated_at ASC;

insertLocal:
INSERT INTO workout(id, user_id, date, name, notes, duration_minutes, updated_at, sync_state)
VALUES (?, ?, ?, ?, ?, ?, ?, 'pending');

updateLocal:
UPDATE workout
SET name = :name, notes = :notes, duration_minutes = :durationMinutes,
    date = :date, updated_at = :updatedAt, sync_state = 'pending'
WHERE id = :id;

upsertFromServer:
INSERT OR REPLACE INTO workout(
    id, user_id, date, name, notes, duration_minutes,
    server_id, updated_at, server_updated_at, sync_state, deleted_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?);

markPushed:
UPDATE workout
SET server_id = :serverId, server_updated_at = :serverUpdatedAt, sync_state = 'synced'
WHERE id = :id;

markConflict:
UPDATE workout SET sync_state = 'conflict', conflict_data = :conflictData WHERE id = :id;

markDeletedLocal:
UPDATE workout SET deleted_at = :deletedAt, updated_at = :updatedAt, sync_state = 'pending' WHERE id = :id;

hardDelete:
DELETE FROM workout WHERE id = :id;
```

### `SyncQueue.sq`

```sql
CREATE TABLE sync_queue (
    op_id TEXT NOT NULL PRIMARY KEY,
    entity TEXT NOT NULL,                -- 'workout', 'meal', ...
    operation TEXT NOT NULL,             -- 'upsert' | 'delete'
    local_id TEXT NOT NULL,
    server_id TEXT,                      -- si es update de algo ya sincronizado
    payload TEXT NOT NULL,               -- JSON del cuerpo
    created_at INTEGER NOT NULL,
    last_attempt_at INTEGER,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    error TEXT
);

CREATE INDEX sync_queue_entity ON sync_queue(entity);
CREATE INDEX sync_queue_created ON sync_queue(created_at);

selectAll:
SELECT * FROM sync_queue ORDER BY created_at ASC;

selectByEntity:
SELECT * FROM sync_queue WHERE entity = :entity ORDER BY created_at ASC;

insert:
INSERT OR REPLACE INTO sync_queue(op_id, entity, operation, local_id, server_id, payload, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?);

markAttempt:
UPDATE sync_queue SET last_attempt_at = :at, attempt_count = attempt_count + 1, error = :error
WHERE op_id = :opId;

delete:
DELETE FROM sync_queue WHERE op_id = :opId;

clear:
DELETE FROM sync_queue;
```

### `SyncCursors.sq`

```sql
CREATE TABLE sync_cursor (
    entity TEXT NOT NULL PRIMARY KEY,
    since INTEGER NOT NULL DEFAULT 0,    -- epoch millis de last pull
    last_cursor_id TEXT                  -- tie-breaker si hay paginación
);

selectByEntity:
SELECT * FROM sync_cursor WHERE entity = :entity;

upsert:
INSERT OR REPLACE INTO sync_cursor(entity, since, last_cursor_id) VALUES (?, ?, ?);

resetAll:
DELETE FROM sync_cursor;
```

### `SyncDevice.sq`

```sql
CREATE TABLE sync_device (
    id INTEGER NOT NULL PRIMARY KEY DEFAULT 1,   -- singleton (siempre id=1)
    device_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    user_id TEXT,                                -- id del usuario autenticado (cuid backend)
    last_sync_at INTEGER,
    CHECK (id = 1)
);

selectDevice:
SELECT * FROM sync_device WHERE id = 1;

upsert:
INSERT OR REPLACE INTO sync_device(id, device_id, device_name, user_id, last_sync_at)
VALUES (1, ?, ?, ?, ?);

clearUser:
UPDATE sync_device SET user_id = NULL, last_sync_at = NULL WHERE id = 1;
```

### `DatabaseFactory` (expect/actual)

`shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/db/DatabaseFactory.kt`:

```kotlin
package uk.malacaran8n.dashboard.db

import app.cash.sqldelight.db.SqlDriver

expect class DatabaseFactory {
    fun createDriver(): SqlDriver
}
```

`shared/src/androidMain/kotlin/uk/malacaran8n/dashboard/db/DatabaseFactory.android.kt`:

```kotlin
package uk.malacaran8n.dashboard.db

import android.content.Context
import app.cash.sqldelight.db.SqlDriver
import app.cash.sqldelight.driver.android.AndroidSqliteDriver

actual class DatabaseFactory(private val context: Context) {
    actual fun createDriver(): SqlDriver =
        AndroidSqliteDriver(DashboardDatabase.Schema, context, "dashboard.db")
}
```

`shared/src/iosMain/kotlin/uk/malacaran8n/dashboard/db/DatabaseFactory.ios.kt`:

```kotlin
package uk.malacaran8n.dashboard.db

import app.cash.sqldelight.db.SqlDriver
import app.cash.sqldelight.driver.native.NativeSqliteDriver

actual class DatabaseFactory {
    actual fun createDriver(): SqlDriver =
        NativeSqliteDriver(DashboardDatabase.Schema, "dashboard.db")
}
```

### Test mínimo `DatabaseSmokeTest.kt`

`shared/src/commonTest/kotlin/uk/malacaran8n/dashboard/db/DatabaseSmokeTest.kt`:

```kotlin
package uk.malacaran8n.dashboard.db

import app.cash.sqldelight.driver.jdbc.sqlite.JdbcSqliteDriver
import kotlin.test.Test
import kotlin.test.assertEquals

class DatabaseSmokeTest {
    @Test
    fun `schema creates and workout insert round-trips`() {
        val driver = JdbcSqliteDriver(JdbcSqliteDriver.IN_MEMORY)
        DashboardDatabase.Schema.create(driver)
        val db = DashboardDatabase(driver)

        db.workoutQueries.insertLocal(
            id = "local-1",
            user_id = "user-1",
            date = 1_700_000_000_000L,
            name = "Test",
            notes = null,
            duration_minutes = 45L,
            updated_at = 1_700_000_000_000L
        )

        val all = db.workoutQueries.selectAllActive("user-1").executeAsList()
        assertEquals(1, all.size)
        assertEquals("Test", all[0].name)
    }
}
```

### Validación Fase 2

```bash
./gradlew :shared:generateCommonMainDashboardDatabaseInterface
./gradlew :shared:verifySqlDelightMigration
./gradlew :shared:testDebugUnitTest
```

Checklist:

- [ ] `./gradlew :shared:generateCommonMainDashboardDatabaseInterface` → clases Kotlin generadas en `shared/build/generated/`.
- [ ] El archivo `shared/src/commonMain/sqldelight/databases/1.db` se crea tras la primera build (schema snapshot para migraciones futuras).
- [ ] `DatabaseSmokeTest` pasa.
- [ ] Inspección manual: `sqlite3 androidApp/build/outputs/apk/debug/` (después de correr en emulador, extraer con `adb shell run-as uk.malacaran8n.dashboard.debug cat databases/dashboard.db > local.db` y abrir en DB Browser for SQLite) muestra todas las tablas.
- [ ] No hay queries con `userId` hardcodeado en `.sq`: todas parametrizan scope.

---

## Fase 3: Capa de red (Ktor) (2–3 h)

### Objetivo

Cliente HTTP tipado para hablar con `/api/mobile/*` del backend, con DTOs, serialización JSON y configuración por entorno.

### Estructura de paquetes

```text
shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/
├── network/
│   ├── ApiClient.kt
│   ├── ApiConfig.kt
│   ├── AuthInterceptor.kt          (Fase 4)
│   ├── dto/
│   │   ├── AuthDto.kt
│   │   ├── SyncDto.kt
│   │   ├── CatalogDto.kt
│   │   ├── WorkoutDto.kt
│   │   ├── CardioDto.kt
│   │   ├── MealDto.kt
│   │   ├── TransactionDto.kt
│   │   └── FamilyDto.kt
│   └── endpoints/
│       ├── AuthApi.kt
│       ├── SyncApi.kt
│       └── CatalogApi.kt
```

### `ApiConfig.kt`

```kotlin
package uk.malacaran8n.dashboard.network

data class ApiConfig(val baseUrl: String) {
    companion object {
        fun fromBuildConfig(baseUrl: String) = ApiConfig(baseUrl)
    }
}
```

En androidApp, `DashboardApp.kt` instanciará con `BuildConfig.BASE_URL` (definido en Fase 1).

### `ApiClient.kt`

```kotlin
package uk.malacaran8n.dashboard.network

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.plugins.logging.LogLevel
import io.ktor.client.plugins.logging.Logging
import io.ktor.client.request.header
import io.ktor.http.ContentType
import io.ktor.http.URLBuilder
import io.ktor.http.appendPathSegments
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.json.Json

object ApiClient {
    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
        explicitNulls = false
    }

    fun create(config: ApiConfig, engine: HttpClientEngine? = null): HttpClient {
        val factory: (HttpClient.() -> Unit) = {
            install(ContentNegotiation) { json(json) }
            install(HttpTimeout) {
                requestTimeoutMillis = 30_000
                connectTimeoutMillis = 10_000
                socketTimeoutMillis = 30_000
            }
            install(Logging) { level = LogLevel.INFO }
            defaultRequest {
                url(config.baseUrl)
                contentType(ContentType.Application.Json)
                header("X-Client", "android")
            }
        }
        return if (engine != null) HttpClient(engine, factory) else HttpClient(factory)
    }
}
```

### DTOs (`dto/AuthDto.kt` como ejemplo)

```kotlin
package uk.malacaran8n.dashboard.network.dto

import kotlinx.serialization.Serializable

@Serializable
data class LoginRequest(
    val email: String,
    val password: String,
    val deviceId: String,
    val deviceName: String,
    val platform: String = "android"
)

@Serializable
data class LoginResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int,
    val user: UserDto
)

@Serializable
data class UserDto(
    val id: String,
    val email: String,
    val name: String?
)

@Serializable
data class RefreshRequest(val refreshToken: String)

@Serializable
data class RefreshResponse(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int
)
```

### DTOs de sync (`dto/SyncDto.kt`)

```kotlin
package uk.malacaran8n.dashboard.network.dto

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class SyncPullRequest(
    val entity: String,
    val since: Long,
    val cursor: String? = null,
    val limit: Int = 500
)

@Serializable
data class SyncPullResponse(
    val entity: String,
    val upserts: List<JsonElement>,
    val deletes: List<DeletedRef>,
    val nextCursor: String? = null,
    val serverTime: Long
)

@Serializable
data class DeletedRef(val id: String, val deletedAt: Long)

@Serializable
data class SyncPushRequest(
    val operations: List<PushOperation>
)

@Serializable
data class PushOperation(
    val opId: String,
    val entity: String,
    val operation: String,        // "upsert" | "delete"
    val serverId: String? = null,
    val payload: JsonElement,
    val clientUpdatedAt: Long,
    val parentRef: ParentRef? = null
)

@Serializable
data class ParentRef(val opId: String)

@Serializable
data class SyncPushResponse(
    val serverTime: Long,
    val results: List<PushResult>
)

@Serializable
data class PushResult(
    val opId: String,
    val status: String,                       // "applied" | "conflict" | "rejected"
    val serverId: String? = null,
    val serverUpdatedAt: Long? = null,
    val reason: String? = null,
    val serverVersion: JsonElement? = null
)
```

### Endpoints (`endpoints/AuthApi.kt` como ejemplo)

```kotlin
package uk.malacaran8n.dashboard.network.endpoints

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import uk.malacaran8n.dashboard.network.dto.LoginRequest
import uk.malacaran8n.dashboard.network.dto.LoginResponse
import uk.malacaran8n.dashboard.network.dto.RefreshRequest
import uk.malacaran8n.dashboard.network.dto.RefreshResponse
import uk.malacaran8n.dashboard.network.dto.UserDto

class AuthApi(private val client: HttpClient) {
    suspend fun login(request: LoginRequest): LoginResponse =
        client.post("/api/mobile/auth/login") { setBody(request) }.body()

    suspend fun refresh(request: RefreshRequest): RefreshResponse =
        client.post("/api/mobile/auth/refresh") { setBody(request) }.body()

    suspend fun logout(): Unit =
        client.post("/api/mobile/auth/logout").body()

    suspend fun me(): UserDto =
        client.post("/api/mobile/auth/me").body()   // (GET si el backend así lo expone)
}
```

### Test con MockEngine

`shared/src/commonTest/kotlin/uk/malacaran8n/dashboard/network/AuthApiTest.kt`:

```kotlin
package uk.malacaran8n.dashboard.network

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.utils.io.ByteReadChannel
import kotlinx.coroutines.test.runTest
import uk.malacaran8n.dashboard.network.dto.LoginRequest
import uk.malacaran8n.dashboard.network.endpoints.AuthApi
import kotlin.test.Test
import kotlin.test.assertEquals

class AuthApiTest {
    @Test
    fun `login deserializa respuesta`() = runTest {
        val engine = MockEngine {
            respond(
                content = ByteReadChannel("""
                  {"accessToken":"a","refreshToken":"r","expiresIn":900,
                   "user":{"id":"u1","email":"u@e.com","name":"U"}}
                """.trimIndent()),
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, "application/json")
            )
        }
        val client = ApiClient.create(ApiConfig("http://test"), engine)
        val api = AuthApi(client)
        val res = api.login(LoginRequest("u@e.com", "x", "d1", "Pixel", "android"))
        assertEquals("a", res.accessToken)
        assertEquals("u1", res.user.id)
    }
}
```

### Validación Fase 3

```bash
./gradlew :shared:testDebugUnitTest --tests "*AuthApiTest*"
./gradlew :shared:compileDebugKotlinAndroid
```

Checklist:

- [ ] `AuthApiTest` pasa.
- [ ] Los DTOs compilan con `kotlinx-serialization` sin errores.
- [ ] `BASE_URL` difiere entre debug (`10.0.2.2:3000`) y release (`dashboard.malacaran8n.uk`).
- [ ] Revisar `./gradlew :androidApp:app:analyze` → sin leaks (por ahora build completa).

> **Nota**: la integración `Auth` plugin (refresh automático) se hace en Fase 4. Aquí dejamos solo el cliente base.

---

## Fase 4: Auth + Token storage (2–3 h)

### Objetivo

Persistir tokens de forma segura y encadenar renovación automática en 401.

### `TokenStorage` (expect/actual)

`shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/auth/TokenStorage.kt`:

```kotlin
package uk.malacaran8n.dashboard.auth

import com.russhwolf.settings.Settings

interface TokenStorage {
    fun saveTokens(accessToken: String, refreshToken: String, expiresInSec: Int)
    fun getAccessToken(): String?
    fun getRefreshToken(): String?
    fun getAccessExpiresAt(): Long?
    fun clear()
}

class SettingsTokenStorage(private val settings: Settings) : TokenStorage {
    override fun saveTokens(accessToken: String, refreshToken: String, expiresInSec: Int) {
        settings.putString(KEY_ACCESS, accessToken)
        settings.putString(KEY_REFRESH, refreshToken)
        settings.putLong(KEY_EXPIRES, nowMillis() + expiresInSec * 1000L)
    }
    override fun getAccessToken(): String? = settings.getStringOrNull(KEY_ACCESS)
    override fun getRefreshToken(): String? = settings.getStringOrNull(KEY_REFRESH)
    override fun getAccessExpiresAt(): Long? = settings.getLongOrNull(KEY_EXPIRES)
    override fun clear() {
        settings.remove(KEY_ACCESS); settings.remove(KEY_REFRESH); settings.remove(KEY_EXPIRES)
    }
    private companion object {
        const val KEY_ACCESS = "mobile.access_token"
        const val KEY_REFRESH = "mobile.refresh_token"
        const val KEY_EXPIRES = "mobile.access_expires_at"
    }
}

expect fun nowMillis(): Long
```

`shared/src/androidMain/kotlin/uk/malacaran8n/dashboard/auth/Now.android.kt`:

```kotlin
package uk.malacaran8n.dashboard.auth
actual fun nowMillis(): Long = System.currentTimeMillis()
```

### Android: envolver `Settings` en `EncryptedSharedPreferences`

`shared/src/androidMain/kotlin/uk/malacaran8n/dashboard/auth/AndroidTokenStorageFactory.kt`:

```kotlin
package uk.malacaran8n.dashboard.auth

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.russhwolf.settings.SharedPreferencesSettings

object AndroidTokenStorageFactory {
    fun create(context: Context): TokenStorage {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        val prefs = EncryptedSharedPreferences.create(
            context,
            "dashboard_secure_prefs",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
        return SettingsTokenStorage(SharedPreferencesSettings(prefs))
    }
}
```

### `DeviceIdProvider` (expect/actual)

`shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/auth/DeviceIdProvider.kt`:

```kotlin
package uk.malacaran8n.dashboard.auth

interface DeviceIdProvider {
    fun deviceId(): String
    fun deviceName(): String
}
```

Android:

```kotlin
package uk.malacaran8n.dashboard.auth

import android.content.Context
import android.os.Build
import java.util.UUID

class AndroidDeviceIdProvider(context: Context) : DeviceIdProvider {
    private val prefs = context.getSharedPreferences("dashboard_device", Context.MODE_PRIVATE)
    override fun deviceId(): String {
        var id = prefs.getString("device_id", null)
        if (id == null) {
            id = UUID.randomUUID().toString()
            prefs.edit().putString("device_id", id).apply()
        }
        return id
    }
    override fun deviceName(): String = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
}
```

### `AuthRepository`

`shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/auth/AuthRepository.kt`:

```kotlin
package uk.malacaran8n.dashboard.auth

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import uk.malacaran8n.dashboard.network.dto.LoginRequest
import uk.malacaran8n.dashboard.network.dto.RefreshRequest
import uk.malacaran8n.dashboard.network.dto.UserDto
import uk.malacaran8n.dashboard.network.endpoints.AuthApi

sealed class AuthState {
    data object Unknown : AuthState()
    data object LoggedOut : AuthState()
    data class LoggedIn(val user: UserDto) : AuthState()
}

class AuthRepository(
    private val api: AuthApi,
    private val tokens: TokenStorage,
    private val deviceIdProvider: DeviceIdProvider,
) {
    private val _state = MutableStateFlow<AuthState>(AuthState.Unknown)
    val state: StateFlow<AuthState> = _state.asStateFlow()

    suspend fun bootstrap() {
        _state.value = if (tokens.getRefreshToken() != null) {
            runCatching { AuthState.LoggedIn(api.me()) }
                .getOrElse { AuthState.LoggedOut }
        } else AuthState.LoggedOut
    }

    suspend fun login(email: String, password: String): Result<UserDto> = runCatching {
        val res = api.login(LoginRequest(
            email = email,
            password = password,
            deviceId = deviceIdProvider.deviceId(),
            deviceName = deviceIdProvider.deviceName(),
            platform = "android"
        ))
        tokens.saveTokens(res.accessToken, res.refreshToken, res.expiresIn)
        _state.value = AuthState.LoggedIn(res.user)
        res.user
    }

    suspend fun refresh(): Result<Unit> = runCatching {
        val refresh = tokens.getRefreshToken() ?: error("No refresh token")
        val res = api.refresh(RefreshRequest(refresh))
        tokens.saveTokens(res.accessToken, res.refreshToken, res.expiresIn)
    }

    suspend fun logout() {
        runCatching { api.logout() }
        tokens.clear()
        _state.value = AuthState.LoggedOut
    }
}
```

### Integrar refresh automático en `ApiClient`

Modificar `ApiClient.create(...)` para instalar el plugin `Auth`:

```kotlin
import io.ktor.client.plugins.auth.Auth
import io.ktor.client.plugins.auth.providers.BearerTokens
import io.ktor.client.plugins.auth.providers.bearer

// dentro de la factory:
install(Auth) {
    bearer {
        loadTokens {
            val access = tokenStorage.getAccessToken()
            val refresh = tokenStorage.getRefreshToken()
            if (access != null && refresh != null)
                BearerTokens(access, refresh) else null
        }
        refreshTokens {
            runCatching {
                val res = unauthenticatedClient.post("/api/mobile/auth/refresh") {
                    setBody(RefreshRequest(oldTokens?.refreshToken.orEmpty()))
                }.body<RefreshResponse>()
                tokenStorage.saveTokens(res.accessToken, res.refreshToken, res.expiresIn)
                BearerTokens(res.accessToken, res.refreshToken)
            }.getOrNull()
        }
        sendWithoutRequest { request ->
            !request.url.encodedPath.contains("/api/mobile/auth/login")
                && !request.url.encodedPath.contains("/api/mobile/auth/refresh")
        }
    }
}
```

Refactor: `ApiClient.create(config, engine, tokenStorage, unauthenticatedClient)` — el `unauthenticatedClient` es una instancia mínima del mismo HttpClient sin el plugin Auth, para evitar recursión.

### Tests

- `TokenStorageTest`: save, get, clear, expires.
- `AuthRepositoryTest` con `MockEngine`: login → LoggedIn; refresh ok; 401 desencadena refresh.

### Validación Fase 4

```bash
./gradlew :shared:testDebugUnitTest
./gradlew :androidApp:installDebug
```

Manual en dispositivo:

- [ ] Login con credenciales válidas → `getRefreshToken()` retorna string no nulo tras la llamada.
- [ ] Kill + relaunch app → `AuthRepository.bootstrap()` → `AuthState.LoggedIn` (no requiere re-login).
- [ ] Forzar expiración: cambiar `expiresIn=1` manualmente → próxima llamada a endpoint protegido gatilla refresh automático.
- [ ] Logout → `getRefreshToken()` retorna null, `SyncDevice.clearUser()` llamado.
- [ ] `adb shell run-as uk.malacaran8n.dashboard.debug ls -la files/shared_prefs/` → `dashboard_secure_prefs.xml` presente (contenido ilegible, cifrado).

---

## Fase 5: Sync engine (4–6 h)

### Objetivo

Motor offline-first: pull delta + push con LWW + resolución de conflictos + cache de catálogo.

### Estructura

```text
shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/sync/
├── SyncEntities.kt           (registro paralelo al backend)
├── SyncState.kt
├── SyncResult.kt
├── PullSyncer.kt
├── PushSyncer.kt
├── ConflictResolver.kt
├── CatalogSyncer.kt
├── SyncEngine.kt
└── mappers/
    ├── WorkoutMappers.kt
    ├── MealMappers.kt
    ├── ...
```

### `SyncEntities.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

// Orden idéntico al backend: padres antes que hijos
object SyncEntities {
    const val WORKOUT = "workout"
    const val EXERCISE = "exercise"
    const val EXERCISE_SET = "exercise_set"
    const val WORKOUT_PROGRESS = "workout_progress"
    const val CARDIO_SESSION = "cardio_session"
    const val MEAL = "meal"
    const val FOOD_ITEM = "food_item"
    const val NUTRITION_GOAL = "nutrition_goal"
    const val FINANCIAL_ACCOUNT = "financial_account"
    const val CREDIT_CARD = "credit_card"
    const val TRANSACTION = "transaction"
    const val BUDGET = "budget"
    const val FAMILY_MEMBER = "family_member"
    const val TIME_LOG = "time_log"
    const val EVENT = "event"
    const val REMINDER = "reminder"

    val PULL_ORDER = listOf(
        FINANCIAL_ACCOUNT, CREDIT_CARD, TRANSACTION, BUDGET,
        FAMILY_MEMBER, TIME_LOG, EVENT, REMINDER,
        WORKOUT, EXERCISE, EXERCISE_SET, CARDIO_SESSION, WORKOUT_PROGRESS,
        FOOD_ITEM, NUTRITION_GOAL, MEAL
    )
    val PUSH_ORDER = PULL_ORDER        // misma dependencia
}
```

### `SyncResult.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

sealed class SyncResult {
    data object Success : SyncResult()
    data class PartialSuccess(val conflicts: Int, val errors: Int) : SyncResult()
    data class Failure(val cause: Throwable) : SyncResult()
    data object Skipped : SyncResult()        // no hay cambios pendientes ni datos nuevos
}
```

### `PullSyncer.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

import kotlinx.coroutines.flow.firstOrNull
import uk.malacaran8n.dashboard.db.DashboardDatabase
import uk.malacaran8n.dashboard.network.dto.SyncPullRequest
import uk.malacaran8n.dashboard.network.endpoints.SyncApi
import uk.malacaran8n.dashboard.sync.mappers.EntityMapper
import uk.malacaran8n.dashboard.sync.mappers.EntityMapperRegistry

class PullSyncer(
    private val db: DashboardDatabase,
    private val api: SyncApi,
    private val mappers: EntityMapperRegistry
) {
    suspend fun pull(entity: String): SyncResult {
        val cursor = db.syncCursorQueries.selectByEntity(entity).executeAsOneOrNull()
        var since = cursor?.since ?: 0L
        var pagingCursor: String? = cursor?.last_cursor_id
        var conflicts = 0

        do {
            val response = api.pull(SyncPullRequest(entity, since, pagingCursor, 500))
            db.transaction {
                response.upserts.forEach { json ->
                    val mapper = mappers.get(entity)
                    mapper.upsertFromServer(db, json)
                }
                response.deletes.forEach { del ->
                    val mapper = mappers.get(entity)
                    mapper.applyDelete(db, del.id, del.deletedAt)
                }
                db.syncCursorQueries.upsert(
                    entity = entity,
                    since = response.serverTime,
                    last_cursor_id = response.nextCursor
                )
            }
            since = response.serverTime
            pagingCursor = response.nextCursor
        } while (pagingCursor != null)

        return if (conflicts > 0) SyncResult.PartialSuccess(conflicts, 0) else SyncResult.Success
    }
}
```

### `PushSyncer.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

import kotlinx.serialization.json.Json
import uk.malacaran8n.dashboard.db.DashboardDatabase
import uk.malacaran8n.dashboard.network.dto.PushOperation
import uk.malacaran8n.dashboard.network.dto.SyncPushRequest
import uk.malacaran8n.dashboard.network.endpoints.SyncApi
import uk.malacaran8n.dashboard.sync.mappers.EntityMapperRegistry

class PushSyncer(
    private val db: DashboardDatabase,
    private val api: SyncApi,
    private val mappers: EntityMapperRegistry,
    private val json: Json,
    private val conflictResolver: ConflictResolver
) {
    suspend fun push(): SyncResult {
        val pending = db.syncQueueQueries.selectAll().executeAsList()
        if (pending.isEmpty()) return SyncResult.Skipped

        val batches = pending.chunked(100)
        var conflicts = 0
        var errors = 0
        batches.forEach { batch ->
            val ops = batch.map {
                PushOperation(
                    opId = it.op_id,
                    entity = it.entity,
                    operation = it.operation,
                    serverId = it.server_id,
                    payload = json.parseToJsonElement(it.payload),
                    clientUpdatedAt = it.created_at
                )
            }
            val response = api.push(SyncPushRequest(ops))
            db.transaction {
                response.results.forEach { result ->
                    val op = batch.first { it.op_id == result.opId }
                    val mapper = mappers.get(op.entity)
                    when (result.status) {
                        "applied" -> {
                            mapper.markPushed(db, op.local_id, result.serverId!!, result.serverUpdatedAt!!)
                            db.syncQueueQueries.delete(op.op_id)
                        }
                        "conflict" -> {
                            conflictResolver.resolve(op, result, mapper)
                            db.syncQueueQueries.delete(op.op_id)
                            conflicts++
                        }
                        "rejected" -> {
                            db.syncQueueQueries.markAttempt(nowMillis(), result.reason, op.op_id)
                            errors++
                        }
                    }
                }
            }
        }
        return when {
            conflicts == 0 && errors == 0 -> SyncResult.Success
            else -> SyncResult.PartialSuccess(conflicts, errors)
        }
    }

    private fun nowMillis() = kotlinx.datetime.Clock.System.now().toEpochMilliseconds()
}
```

### `ConflictResolver.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

import kotlinx.serialization.json.Json
import uk.malacaran8n.dashboard.db.DashboardDatabase
import uk.malacaran8n.dashboard.network.dto.PushResult
import uk.malacaran8n.dashboard.network.dto.PushOperation
import uk.malacaran8n.dashboard.sync.mappers.EntityMapper

class ConflictResolver(private val db: DashboardDatabase, private val json: Json) {
    fun resolve(op: PushOperation, result: PushResult, mapper: EntityMapper) {
        // Estrategia LWW: aplicar serverVersion localmente y marcar conflict_data para UI.
        val serverVersion = result.serverVersion ?: return
        mapper.upsertFromServer(db, serverVersion)
        mapper.markConflict(db, op.serverId ?: return, json.encodeToString(JsonElement.serializer(), serverVersion))
    }
}
```

### `SyncEngine.kt`

```kotlin
package uk.malacaran8n.dashboard.sync

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class SyncEngine(
    private val catalog: CatalogSyncer,
    private val pushSyncer: PushSyncer,
    private val pullSyncer: PullSyncer
) {
    private val mutex = Mutex()

    suspend fun syncNow(): SyncResult = mutex.withLock {
        runCatching {
            catalog.sync()
            val pushResult = pushSyncer.push()
            SyncEntities.PULL_ORDER.forEach { entity ->
                pullSyncer.pull(entity)
            }
            pushResult
        }.getOrElse { SyncResult.Failure(it) }
    }
}
```

### Mappers

Uno por entidad. Patrón:

```kotlin
interface EntityMapper {
    fun upsertFromServer(db: DashboardDatabase, payload: JsonElement)
    fun applyDelete(db: DashboardDatabase, serverId: String, deletedAt: Long)
    fun markPushed(db: DashboardDatabase, localId: String, serverId: String, serverUpdatedAt: Long)
    fun markConflict(db: DashboardDatabase, serverId: String, conflictData: String)
    fun buildPushPayload(row: Any): JsonElement
}

class EntityMapperRegistry(private val mappers: Map<String, EntityMapper>) {
    fun get(entity: String): EntityMapper =
        mappers[entity] ?: error("No mapper for $entity")
}
```

Ejemplo `WorkoutMapper`:

```kotlin
class WorkoutMapper(private val json: Json) : EntityMapper {
    override fun upsertFromServer(db: DashboardDatabase, payload: JsonElement) {
        val dto = json.decodeFromJsonElement(WorkoutDto.serializer(), payload)
        db.workoutQueries.upsertFromServer(
            id = dto.clientId ?: dto.id,
            user_id = dto.userId,
            date = dto.date,
            name = dto.name,
            notes = dto.notes,
            duration_minutes = dto.durationMinutes?.toLong(),
            server_id = dto.id,
            updated_at = dto.updatedAt,
            server_updated_at = dto.updatedAt,
            deleted_at = dto.deletedAt
        )
    }
    // ... resto
}
```

### Tests obligatorios

- `ConflictResolverTest`: 6 escenarios (local newer, server newer, server deleted, tie, missing server, validation fail).
- `SyncEngineTest` con `MockEngine` + SQLite in-memory: ciclo pull → mutate → push → pull.
- `PullSyncerTest`: paginación con `nextCursor` multi-página.

### Validación Fase 5

```bash
./gradlew :shared:testDebugUnitTest --tests "*sync*"
./gradlew :shared:testDebugUnitTest
./gradlew koverHtmlReport     # si se añade kover; opcional
```

Checklist:

- [ ] Todos los tests de `sync/` verdes.
- [ ] Cobertura del paquete `sync/` >80% (verificar con plugin Kover si se configura).
- [ ] Simulación E2E en test: insertar 3 workouts locales, push → 3 serverId asignados; pull con `since=0` → 3 regresan con mismos IDs; delete uno local + push → pull regresa tombstone.
- [ ] Escenario de conflicto: row con `updated_at` local < server → tras push, row local queda con `sync_state='conflict'` y `conflict_data` poblado.

---

## Fase 6: Repositorios y DI Koin (2–3 h)

### Objetivo

Cada módulo expone un Repository que la UI consume (Flow para listas; suspend para mutaciones). DI completa en Koin.

### Patrón de Repository

```kotlin
package uk.malacaran8n.dashboard.domain.workout

import app.cash.sqldelight.coroutines.asFlow
import app.cash.sqldelight.coroutines.mapToList
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.json.Json
import uk.malacaran8n.dashboard.db.DashboardDatabase
import uk.malacaran8n.dashboard.sync.mappers.WorkoutMapper
import java.util.UUID

class WorkoutRepository(
    private val db: DashboardDatabase,
    private val currentUserId: () -> String,
    private val mapper: WorkoutMapper,
    private val json: Json
) {
    fun observeActive(): Flow<List<Workout>> =
        db.workoutQueries.selectAllActive(currentUserId())
            .asFlow()
            .mapToList(Dispatchers.Default)
            .map { rows -> rows.map { it.toDomain() } }

    suspend fun create(draft: WorkoutDraft): String {
        val id = UUID.randomUUID().toString()
        val now = nowMillis()
        db.transaction {
            db.workoutQueries.insertLocal(
                id = id,
                user_id = currentUserId(),
                date = draft.date,
                name = draft.name,
                notes = draft.notes,
                duration_minutes = draft.durationMinutes?.toLong(),
                updated_at = now
            )
            db.syncQueueQueries.insert(
                op_id = UUID.randomUUID().toString(),
                entity = "workout",
                operation = "upsert",
                local_id = id,
                server_id = null,
                payload = mapper.buildPushPayload(draft).toString(),
                created_at = now
            )
        }
        return id
    }

    suspend fun delete(localId: String) {
        val now = nowMillis()
        db.transaction {
            db.workoutQueries.markDeletedLocal(now, now, localId)
            db.syncQueueQueries.insert(
                op_id = UUID.randomUUID().toString(),
                entity = "workout",
                operation = "delete",
                local_id = localId,
                server_id = db.workoutQueries.selectById(localId).executeAsOneOrNull()?.server_id,
                payload = "{}",
                created_at = now
            )
        }
    }
}
```

Idéntico patrón para: `ExerciseRepository`, `CardioRepository`, `MealRepository`, `FoodItemRepository`, `TransactionRepository`, `FinancialAccountRepository`, `CreditCardRepository`, `BudgetRepository`, `FamilyMemberRepository`, `TimeLogRepository`, `EventRepository`, `ReminderRepository`, `CatalogRepository`.

### Módulos Koin

`shared/src/commonMain/kotlin/uk/malacaran8n/dashboard/di/CommonModule.kt`:

```kotlin
package uk.malacaran8n.dashboard.di

import org.koin.dsl.module

val commonModule = module {
    single { ApiClient.create(get(), engine = null, tokenStorage = get()) }
    single { AuthApi(get()) }
    single { SyncApi(get()) }
    single { CatalogApi(get()) }
    single { AuthRepository(get(), get(), get()) }

    // Mappers
    factory { WorkoutMapper(get()) }
    single { EntityMapperRegistry(mapOf(
        "workout" to get<WorkoutMapper>(),
        // ... resto
    )) }

    // Sync
    single { ConflictResolver(get(), get()) }
    single { PullSyncer(get(), get(), get()) }
    single { PushSyncer(get(), get(), get(), get(), get()) }
    single { CatalogSyncer(get(), get()) }
    single { SyncEngine(get(), get(), get()) }

    // Repositories
    factory { WorkoutRepository(get(), { getAuthenticatedUserId(get()) }, get(), get()) }
    // ...
}

private fun getAuthenticatedUserId(authRepo: AuthRepository): String =
    (authRepo.state.value as? AuthState.LoggedIn)?.user?.id
        ?: error("No authenticated user")
```

`shared/src/androidMain/kotlin/uk/malacaran8n/dashboard/di/AndroidModule.kt`:

```kotlin
package uk.malacaran8n.dashboard.di

import androidx.work.WorkManager
import org.koin.android.ext.koin.androidContext
import org.koin.dsl.module
import uk.malacaran8n.dashboard.BuildConfig
import uk.malacaran8n.dashboard.auth.AndroidDeviceIdProvider
import uk.malacaran8n.dashboard.auth.AndroidTokenStorageFactory
import uk.malacaran8n.dashboard.db.DatabaseFactory
import uk.malacaran8n.dashboard.db.DashboardDatabase
import uk.malacaran8n.dashboard.network.ApiConfig

val androidModule = module {
    single { ApiConfig(BuildConfig.BASE_URL) }
    single { AndroidTokenStorageFactory.create(androidContext()) }
    single { AndroidDeviceIdProvider(androidContext()) }
    single { DatabaseFactory(androidContext()) }
    single { DashboardDatabase(get<DatabaseFactory>().createDriver()) }
    single { WorkManager.getInstance(androidContext()) }
}
```

### `DashboardApp.kt` (Application)

```kotlin
package uk.malacaran8n.dashboard

import android.app.Application
import org.koin.android.ext.koin.androidContext
import org.koin.androidx.workmanager.koin.workManagerFactory
import org.koin.core.context.startKoin
import uk.malacaran8n.dashboard.di.androidModule
import uk.malacaran8n.dashboard.di.commonModule

class DashboardApp : Application() {
    override fun onCreate() {
        super.onCreate()
        startKoin {
            androidContext(this@DashboardApp)
            workManagerFactory()
            modules(commonModule, androidModule)
        }
    }
}
```

Registrar en `androidApp/src/main/AndroidManifest.xml`:

```xml
<application android:name=".DashboardApp" ...>
```

### Validación Fase 6

- [ ] `./gradlew :shared:assembleDebug :androidApp:assembleDebug` verde.
- [ ] `./gradlew :androidApp:installDebug` → app arranca sin crash. Revisar logcat: `startKoin` sin errores de `KoinException`.
- [ ] Test de integración: `WorkoutRepository.create(draft)` → `db.workoutQueries.selectAllActive` emite la fila; `db.syncQueueQueries.selectAll` incluye la op.
- [ ] Con auth logged out: crear workout lanza error controlado (`getAuthenticatedUserId`).

---

## Fase 7: UI Compose — Auth + Navegación + Tema (2–3 h)

### Objetivo

Estructura base de UI con splash, login, shell principal con bottom navigation, y tema Material3 alineado visualmente con el dashboard web.

### Tema

`androidApp/src/main/java/uk/malacaran8n/dashboard/ui/theme/`:

- `Color.kt` — tokens tomados de `code/tailwind.config.ts`:
  - Primary = `hsl(221 83% 53%)` (blue-600 del web)
  - Secondary = `hsl(262 83% 58%)` (purple)
  - Background = `hsl(0 0% 100%)` light / `hsl(224 71% 4%)` dark
- `Type.kt` — Inter / sans fallback.
- `Theme.kt` — `DashboardTheme` con `darkTheme` respetando `isSystemInDarkTheme()`.

### Navegación

`ui/nav/AppNavHost.kt`:

```kotlin
@Composable
fun AppNavHost(
    navController: NavHostController,
    authState: AuthState
) {
    NavHost(navController, startDestination = if (authState is AuthState.LoggedIn) "home" else "login") {
        composable("login") { LoginScreen(onLoggedIn = { navController.navigate("home") { popUpTo("login") { inclusive = true } } }) }
        composable("home") { HomeScreen(navController) }
        composable("workouts") { WorkoutsListScreen(navController) }
        composable("workouts/new") { WorkoutFormScreen(onDone = { navController.popBackStack() }) }
        composable("meals") { MealsTodayScreen(navController) }
        composable("finance") { TransactionsListScreen(navController) }
        composable("family") { FamilyMembersScreen(navController) }
        composable("settings") { SettingsScreen(navController) }
    }
}
```

### `MainActivity.kt`

```kotlin
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            DashboardTheme {
                val navController = rememberNavController()
                val authRepo: AuthRepository = koinInject()
                val authState by authRepo.state.collectAsStateWithLifecycle()
                LaunchedEffect(Unit) { authRepo.bootstrap() }
                AppNavHost(navController, authState)
            }
        }
    }
}
```

### `LoginScreen`

ViewModel con `login(email, password)`, `loading: StateFlow<Boolean>`, `error: StateFlow<String?>`. UI: dos `OutlinedTextField`, botón, `CircularProgressIndicator` condicional.

### Validación Fase 7

- [ ] Launch en emulador: splash corto, luego Login (no autenticado) o Home (autenticado).
- [ ] Login con credenciales válidas navega a Home y elimina Login del back stack.
- [ ] Rotar pantalla durante login preserva estado del ViewModel (texto en campos).
- [ ] Modo oscuro del sistema → tema se adapta automáticamente.
- [ ] `adb logcat` sin `StrictMode` violations en `onCreate`.

---

## Fase 8: UI Compose — Módulos MVP (4 semanas total)

> Cada módulo repite el mismo patrón: `ListScreen` → `FormScreen` → `DetailScreen`, consumiendo `Repository` vía ViewModel. Tests Compose UI para el golden path.

### Módulo Gym (1 semana)

Pantallas:

- `WorkoutsListScreen`: FAB añade workout; cards con nombre, fecha, volumen.
- `WorkoutFormScreen`: nombre, fecha picker, lista dinámica de ejercicios (añadir sets).
- `ExerciseHistoryScreen`: chart de progreso por ejercicio (usar `compose-charts`).

Validación módulo Gym:

- [ ] Crear workout offline (airplane mode) → aparece en lista con badge "pending".
- [ ] Reconectar + sync manual → badge desaparece, fila se ve igual en web.
- [ ] Editar en web → próximo pull refleja cambio en móvil.

### Módulo Nutrition (1 semana)

Pantallas:

- `MealsTodayScreen`: cards por comida del día (desayuno, comida, cena, snacks); totales macro.
- `MealFormScreen`: selector de foodItem con búsqueda, gramos, multi-foodItem por comida.
- `NutritionProgressScreen`: gráfica de calorías vs goal.

Validación:

- [ ] Añadir meal y verificar que `sync_queue` crece.
- [ ] Conflicto: editar misma meal en web con `updatedAt` futuro y en móvil → tras sync, móvil muestra badge "conflict" y contenido del server.

### Módulo Finance (1 semana)

Pantallas:

- `TransactionsListScreen`: filtros por cuenta, rango fecha, categoría.
- `TransactionFormScreen`: cuenta, cantidad, categoría (via `CatalogPicker`), fecha, nota.
- `AccountsScreen`: balance por cuenta.

Validación:

- [ ] Crear 20 transactions consecutivas offline → `sync_queue` = 20 rows.
- [ ] Sync batch → todas aplicadas, `sync_queue` vacío.
- [ ] Badges on-chain (si aplica): transactions de cuenta onchain se muestran read-only con nota "auto".

### Módulo Family (1 semana)

Pantallas:

- `MembersListScreen`: cards con nombre, relación, próximo evento.
- `TimeLogFormScreen`: miembro, fecha, descripción, duración.
- `EventsScreen`: calendario mensual con eventos.
- `MemberDetailScreen`: historial de timelogs y eventos.

Validación:

- [ ] Crear member + timelog + event → tras sync todos visibles en web.
- [ ] Delete member → cascada soft-delete de timelogs/events.

### Componentes compartidos

`ui/shared/`:

- `CatalogPicker.kt`: BottomSheet con árbol jerárquico (parent/child); busca con `SearchBar`.
- `SyncStatusBanner.kt`: barra superior amarilla si hay `sync_queue.count > 0` o red offline.
- `ConflictResolutionDialog.kt`: muestra diff local vs server, botones "Keep local" / "Use server".

### Tests Compose UI por módulo

Para cada módulo, al menos un test en `androidApp/src/androidTest/java/...`:

```kotlin
@Test
fun workoutsList_fab_opensForm() {
    composeRule.setContent { DashboardTheme { WorkoutsListScreen(navControllerSpy) } }
    composeRule.onNodeWithContentDescription("Add workout").performClick()
    verify(navControllerSpy).navigate("workouts/new")
}
```

### Validación Fase 8 global

- [ ] Los 4 módulos completos corriendo en emulador y dispositivo real.
- [ ] Tests Compose UI >70% cobertura por módulo.
- [ ] E2E manual por módulo (crear, editar, borrar offline + sync) documentado con screenshots en `docs/mobile/qa/fase-8.md`.
- [ ] No hay cuelgues de UI (> 16 ms) durante scroll de listas 1k items; usar `LazyColumn` con `key(id)`.

---

## Fase 9: WorkManager + Biometric + polish (1 semana)

### Objetivo

Sync automático en background, biometría para proteger refresh token, settings finales.

### `SyncWorker.kt`

`androidApp/src/main/java/uk/malacaran8n/dashboard/worker/SyncWorker.kt`:

```kotlin
class SyncWorker(
    appContext: Context,
    params: WorkerParameters,
    private val engine: SyncEngine
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result =
        when (val result = engine.syncNow()) {
            SyncResult.Success, SyncResult.Skipped -> Result.success()
            is SyncResult.PartialSuccess -> if (result.errors > 0) Result.retry() else Result.success()
            is SyncResult.Failure -> Result.retry()
        }
}
```

### Programación en `DashboardApp.onCreate()`

```kotlin
val periodicRequest = PeriodicWorkRequestBuilder<SyncWorker>(30, TimeUnit.MINUTES)
    .setConstraints(
        Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
    )
    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
    .build()

WorkManager.getInstance(this).enqueueUniquePeriodicWork(
    "dashboard_sync",
    ExistingPeriodicWorkPolicy.KEEP,
    periodicRequest
)
```

### OneTime tras mutación (desde repos)

En cada `Repository.create/update/delete`, encolar OneTime con delay 3s (debounce natural):

```kotlin
fun enqueueOneTimeSync(wm: WorkManager) {
    val request = OneTimeWorkRequestBuilder<SyncWorker>()
        .setInitialDelay(3, TimeUnit.SECONDS)
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .build()
    wm.enqueueUniqueWork("sync_debounced", ExistingWorkPolicy.REPLACE, request)
}
```

### Biometric opt-in

`ui/settings/BiometricSetupScreen.kt`:

```kotlin
val executor = ContextCompat.getMainExecutor(context)
val prompt = BiometricPrompt(activity, executor, object : BiometricPrompt.AuthenticationCallback() {
    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        // unlock refresh token: mover de EncryptedSharedPreferences regular a uno ligado a BiometricKey
        tokenStorage.bindBiometric(result.cryptoObject!!)
    }
})
val info = BiometricPrompt.PromptInfo.Builder()
    .setTitle("Dashboard")
    .setSubtitle("Desbloquea tu refresh token con biometría")
    .setNegativeButtonText("Cancelar")
    .build()
prompt.authenticate(info)
```

(Implementación completa con `CryptoObject` usando `KeyStore` androidx — añadir helper `BiometricKeyManager.kt`.)

### Settings screen

Pantalla con:

- Perfil: nombre, email (del `AuthState.LoggedIn`).
- Sync status: última `last_sync_at`, pending count, botón "Sync now".
- Tema: `System` / `Light` / `Dark` (DataStore persistente).
- Biometric: toggle con paso de `BiometricSetupScreen`.
- Logout: borra tokens + clear DB.
- "Borrar cache local" (mantiene tokens pero limpia entidades + cursors; próximo sync hará full pull).

### Validación Fase 9

```bash
adb shell dumpsys jobscheduler | grep -A 5 dashboard
```

- [ ] `WorkManager` muestra `dashboard_sync` programado cada 30 min.
- [ ] Airplane mode + crear entidad → al reactivar red, OneTime aplica en <1 min.
- [ ] Biometric: logout + re-login → app pide biometría en siguiente arranque si opt-in activo.
- [ ] Rotar entre Settings `Dark ↔ Light` → tema cambia inmediatamente sin restart.
- [ ] "Borrar cache local" → `dashboard.db` tamaño cae; próximo sync trae todo de nuevo.

---

## Fase 10: Distribución (1 semana)

### Keystore de release

Comandos que ejecuta el **usuario** (no el agente — la passphrase nunca entra al prompt):

```bash
cd /home/badfaceserverlap/personal-dashboard
keytool -genkeypair -v -keystore mobile/keystores/dashboard-release.jks \
  -keyalg RSA -keysize 4096 -validity 10000 -alias dashboard \
  -storetype JKS
```

- Guarda la passphrase en gestor de contraseñas (Bitwarden / 1Password).
- **NUNCA** commitees `*.jks` ni `keystore.properties`.

Añadir a `.gitignore` global (verificar que ya está):

```text
mobile/keystores/
mobile/**/*.jks
```

### Variables de entorno para CI/build

En `~/.bashrc` o equivalente (ajustar):

```bash
export DASHBOARD_KEYSTORE_PATH=/home/badfaceserverlap/personal-dashboard/mobile/keystores/dashboard-release.jks
export DASHBOARD_KEYSTORE_PASSWORD=<passphrase>
export DASHBOARD_KEY_ALIAS=dashboard
export DASHBOARD_KEY_PASSWORD=<passphrase>
```

Con `./gradlew :androidApp:bundleRelease` ya usa estas vía `signingConfigs["release"]`.

### `proguard-rules.pro`

`androidApp/proguard-rules.pro`:

```proguard
# kotlinx-serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt

-keepclassmembers class uk.malacaran8n.dashboard.network.dto.** {
    *** Companion;
}
-keepclasseswithmembers class uk.malacaran8n.dashboard.network.dto.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class uk.malacaran8n.dashboard.network.dto.**$$serializer { *; }

# Ktor
-keepattributes Signature,RuntimeVisibleAnnotations,AnnotationDefault
-keep class io.ktor.** { *; }

# SQLDelight (casi todas las reglas son consumer rules; por si acaso)
-keep class app.cash.sqldelight.** { *; }

# Koin
-keep class org.koin.** { *; }
```

### Script `ci/bump-version.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION_CODE=$(git rev-list --count HEAD)
sed -i "s/versionCode = [0-9]*/versionCode = $VERSION_CODE/" mobile/androidApp/build.gradle.kts
echo "versionCode bumped to $VERSION_CODE"
```

### Build AAB para Play Console

```bash
cd /home/badfaceserverlap/personal-dashboard/mobile
./gradlew :androidApp:bundleRelease
ls -la androidApp/build/outputs/bundle/release/
# androidApp-release.aab
```

Verificar firma:

```bash
keytool -printcert -jarfile androidApp/build/outputs/bundle/release/androidApp-release.aab
```

### Play Console

Pasos manuales del **usuario**:

1. https://play.google.com/console → Crear app "Personal Dashboard".
2. Categoría: Productividad. Audiencia: solo mayores de 18.
3. `Testing > Internal testing > Create new release`.
4. Subir `androidApp-release.aab`.
5. Completar lista de chequeo (privacidad, contenido, anuncios, IAP = no).
6. `Testers`: crear lista con `luis.miguel.badface@gmail.com`. Guardar "opt-in URL".
7. `Review release > Start rollout to internal testing`.
8. Esperar ~30 min de propagación.
9. El tester recibe email, acepta opt-in, instala desde Play Store.

### Rollback

Si la AAB rompe en producción:

- Play Console: `Internal testing > Releases > Halt rollout`.
- Subir nueva release (no se puede bajar versionCode).
- Comunicar a testers.

### Validación Fase 10

- [ ] `./gradlew :androidApp:bundleRelease` genera AAB firmada con la key correcta.
- [ ] `bundletool build-apks --bundle=androidApp-release.aab --output=test.apks --mode=universal --ks=...` + instala en emulador físico → app abre, login funciona, sync funciona.
- [ ] Play Console acepta la AAB sin errores de validación.
- [ ] Tester recibe email, instala desde Play Store.
- [ ] E2E completo post-install: login → crear workout → ver en web → editar en web → pull en móvil → actualización visible.
- [ ] Monitoreo inicial: Play Console > Android vitals sin crashes en primera hora.

---

## Commits y PRs del branch

Al terminar cada fase, commit atómico:

```bash
git add mobile/gradle/libs.versions.toml mobile/build.gradle.kts mobile/settings.gradle.kts
git add mobile/shared/build.gradle.kts mobile/androidApp/build.gradle.kts
git commit -m "feat(mobile): fase 1 — configuración Gradle y dependencias

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

Al final del documento, PR desde `feature/mobile-android-app` a `main`:

```bash
gh pr create --base main --title "feat: Android KMM app (MVP)" --body "$(cat <<'EOF'
## Resumen

- App Android nativa KMM con módulos Gym / Nutrition / Finance / Family.
- Offline-first: SQLDelight + Ktor + SyncEngine con LWW.
- WorkManager cada 30 min + OneTime post-mutación.
- Biometric opt-in para refresh token.
- Build firmada lista para Internal Testing en Play Console.

## Módulos cubiertos

- [x] Auth (login / refresh / logout / biometric)
- [x] Sync engine (pull delta + push batch + catálogo ETag)
- [x] Gym (workouts, exercises, sets, cardio, progress)
- [x] Nutrition (meals, food items, goals)
- [x] Finance (transactions, accounts, credit cards, budgets)
- [x] Family (members, time logs, events, reminders)

## Validación

- Fases 0-10 con checklists verdes (ver `docs/mobile/qa/*.md`).
- Tests: `./gradlew :shared:testDebugUnitTest :androidApp:testDebug` verdes.
- Instrumentation: `./gradlew :androidApp:connectedDebugAndroidTest` verde en Pixel 7 API 34.
- E2E manual en dispositivo real + sync bi-direccional con web.

## Prerrequisitos

- Backend mobile desplegado (PR #XX — `feature/mobile-backend-sync`).
- Keystore de release generado y env vars configuradas.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

---

## Troubleshooting común

| Síntoma | Causa probable | Fix |
|---------|----------------|-----|
| `Could not resolve io.ktor:ktor-client-darwin` al compilar iOS | target iOS configurado pero sin dependencia | verificar `iosMain.dependencies` en `shared/build.gradle.kts` |
| `DashboardDatabase.Schema` no existe | SQLDelight no generó | `./gradlew :shared:generateCommonMainDashboardDatabaseInterface` |
| App crashea en `onCreate` con `KoinException: NoBeanDefFoundException: SyncApi` | falta `single { SyncApi(get()) }` en `commonModule` | revisar `CommonModule.kt` |
| `EncryptedSharedPreferences` lanza `AEADBadTagException` tras uninstall/reinstall | clave vieja en keystore del dispositivo | `settings > apps > dashboard > storage > clear data` |
| Sync produce `409 Conflict` masivo | reloj del dispositivo desfasado | verificar `nowMillis()` contra `response.serverTime`; si diverge >60s, alertar al usuario |
| APK debug instala, release no (`INSTALL_PARSE_FAILED_NO_CERTIFICATES`) | env vars `DASHBOARD_KEYSTORE_*` no cargadas | `env | grep DASHBOARD_` antes de correr `bundleRelease` |
| `IllegalStateException: No authenticated user` al abrir app recién instalada | UI pidiendo data antes de `AuthRepository.bootstrap()` | asegurar `LaunchedEffect(Unit) { authRepo.bootstrap() }` antes de `NavHost` |

---

## Referencias cruzadas

- Backend: `/home/badfaceserverlap/personal-dashboard/docs/mobile/BACKEND_IMPLEMENTATION.md` — **debe estar en Fase 6 validada antes de empezar Fase 3 aquí**.
- Contrato API: Anexo A de `BACKEND_IMPLEMENTATION.md` (auth, sync, catalog shapes).
- Catálogo Prisma: `code/prisma/schema.prisma` (fuente de verdad de campos por entidad).
- Validaciones Zod backend: `code/lib/validations/*.ts` — replicar restricciones en cliente cuando sea útil (UX), pero el backend sigue siendo la autoridad.
- Tailwind tokens para tema: `code/tailwind.config.ts`.

---

## Checklist final GO/NO-GO para producción

- [ ] Todas las 10 fases con validación verde.
- [ ] Backend desplegado y estable >7 días en producción.
- [ ] 100% de tests (unit + instrumented) verdes en CI.
- [ ] E2E manual en al menos 2 dispositivos físicos distintos (un Pixel, un Samsung).
- [ ] Cuenta del usuario puede instalar desde Play Store Internal Testing.
- [ ] Login, creación de entidad, sync bidireccional funciona en los 4 módulos.
- [ ] WorkManager ejecuta sync periódico sin drain de batería (<2%/día en background).
- [ ] No hay `ANR` ni `FATAL EXCEPTION` en `logcat` durante 1h de uso continuo.
- [ ] Política de privacidad publicada (requisito Play Console).
- [ ] Documentación de usuario en `docs/mobile/USER_GUIDE.md` (opcional pero recomendado).
