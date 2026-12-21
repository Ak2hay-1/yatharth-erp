#!/usr/bin/env python3
"""Sets the app id, adds the libraries MainActivity.kt needs and wires optional
release signing into android/app/build.gradle.kts. Safe to run more than once."""
import re
from pathlib import Path

GRADLE = Path(__file__).resolve().parent.parent / "android" / "app" / "build.gradle.kts"
APP_ID = "in.yatharthafoods.erp"

s = GRADLE.read_text()

s = re.sub(r'applicationId\s*=\s*"[^"]+"', f'applicationId = "{APP_ID}"', s)

if "import java.util.Properties" not in s:
    s = "import java.io.FileInputStream\nimport java.util.Properties\n\n" + s

if "val keystoreProperties" not in s:
    s = s.replace(
        "android {",
        '''// Release signing: android/key.properties (never committed) holds the Play upload key.
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

android {''',
        1,
    )

if 'create("release")' not in s:
    s = s.replace(
        "    buildTypes {",
        '''    signingConfigs {
        create("release") {
            keyAlias = keystoreProperties["keyAlias"] as String?
            keyPassword = keystoreProperties["keyPassword"] as String?
            storeFile = (keystoreProperties["storeFile"] as String?)?.let { file(it) }
            storePassword = keystoreProperties["storePassword"] as String?
        }
    }

    buildTypes {''',
        1,
    )
    s = s.replace(
        'signingConfig = signingConfigs.getByName("debug")',
        'signingConfig = if (keystorePropertiesFile.exists()) signingConfigs.getByName("release") else signingConfigs.getByName("debug")',
        1,
    )

if "androidx.core:core-ktx" not in s:
    s = s.rstrip() + '''

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
}
'''

GRADLE.write_text(s)
print(f"Configured {GRADLE.name}: applicationId {APP_ID}")
