plugins {
    id("com.android.application")
}

// The signing key stays outside the repo. Without these variables the release build is not signed.
val keystore: String? = System.getenv("GYMNIVORE_KEYSTORE")

android {
    namespace = "com.mrayyan6.gymnivore"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.mrayyan6.gymnivore"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("GYMNIVORE_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("GYMNIVORE_KEY_ALIAS")
                keyPassword = System.getenv("GYMNIVORE_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.browser:browser:1.10.0")
    testImplementation("junit:junit:4.13.2")
    // The JSON classes in android.jar are empty shells in unit tests.
    testImplementation("org.json:json:20261213")
}
