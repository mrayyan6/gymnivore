# Gymnivore widgets

A web app cannot put a widget on the home screen, so each phone gets a small helper. Both show the same six items: today's workout, the next exercise, sets, calories, protein, and the monthly goal with this week's workouts.

## First: put in your own address

The files here use the placeholder `https://gymnivore.example.com`. Replace it with the address of your own site, without a slash at the end, then redeploy the site and build the app:

| File | Where |
|---|---|
| `widgets/scriptable/Gymnivore.js` | `SITE` near the top |
| `android/app/src/main/res/values/strings.xml` | twice: in `site` and in `asset_statements` |

## Get a token

1. Open Gymnivore on the phone that will have the widget.
2. Go to Settings, Home screen widget, Add a phone.
3. Make a token and copy it. It is shown once. If you lose it, cancel it and make a new one.

The token can read the summary of today, and add or update steps and workouts from Samsung Health. It cannot read or change anything else, and it does not work as a login.

## iPhone (Scriptable, iOS 17 or later)

1. Install the free app Scriptable from the App Store.
2. In Gymnivore, choose iPhone when you add the phone, and tap Copy the script. It is the same text as `scriptable/Gymnivore.js`.
3. In Scriptable, tap the plus sign, paste it, and name the script Gymnivore.
4. Run it once and paste the token. It is kept in the iPhone's Keychain.
5. Add a Scriptable widget to the home screen, small or medium. Hold it, tap Edit Widget, and pick Gymnivore as the script.

Run the script again to change or remove the token. iOS decides when the widget refreshes, usually every 30 minutes or later.

## Android

The `android` folder has the app with the widget, the reminders and the link to Samsung Health. It runs on Android 8 and later. Samsung Health needs Android 14 or later.

### What you need

* JDK 21
* The Android SDK with platform 36 and build tools 36.0.0, and `ANDROID_HOME` set to its folder

In Android Studio, open SDK Manager and tick platform 36 and build tools 36.0.0. With only the command line tools, run this once:

```
sdkmanager "platforms;android-36" "build-tools;36.0.0"
sdkmanager --licenses
```

Gradle does not have to be installed. The first build downloads it.

### Test build

Start in the main folder of the project. On Windows, in PowerShell:

```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleDebug
```

On Linux or Mac:

```sh
cd android
sh ./gradlew testDebugUnitTest assembleDebug
```

The app is `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to the phone and install it. Then hold an empty spot on the home screen, choose Widgets, then Gymnivore, and paste the token.

### Make the signing key, once

Keep the key outside this folder, and keep a copy of the file and its password in a safe place. Without the same key, later versions cannot be installed over the old one. `keytool` comes with the JDK and asks for a new password and a name.

On Windows, in PowerShell:

```powershell
New-Item -ItemType Directory -Force C:\keys
keytool -genkeypair -v -keystore C:\keys\gymnivore.jks -alias gymnivore -keyalg RSA -keysize 4096 -validity 10000
```

On Linux or Mac:

```sh
mkdir -p "$HOME/keys"
keytool -genkeypair -v -keystore "$HOME/keys/gymnivore.jks" -alias gymnivore -keyalg RSA -keysize 4096 -validity 10000
```

### Release build, for every version

On Windows, in PowerShell, inside the `android` folder:

```powershell
$env:GYMNIVORE_KEYSTORE = "C:\keys\gymnivore.jks"
$env:GYMNIVORE_KEY_ALIAS = "gymnivore"
$env:GYMNIVORE_KEYSTORE_PASSWORD = (Get-Credential -UserName key -Message "Password of the key file").GetNetworkCredential().Password
$env:GYMNIVORE_KEY_PASSWORD = $env:GYMNIVORE_KEYSTORE_PASSWORD
.\gradlew.bat assembleRelease
```

On Linux or Mac, inside the `android` folder, run this line first. Then type the password and press Enter. You do not see it while you type.

```sh
read -rs GYMNIVORE_KEYSTORE_PASSWORD
```

Then:

```sh
export GYMNIVORE_KEYSTORE="$HOME/keys/gymnivore.jks"
export GYMNIVORE_KEY_ALIAS="gymnivore"
export GYMNIVORE_KEYSTORE_PASSWORD
export GYMNIVORE_KEY_PASSWORD="$GYMNIVORE_KEYSTORE_PASSWORD"
sh ./gradlew assembleRelease
```

Both ways keep the password out of the history of the terminal. Give the full path of the key file. Close the terminal afterwards.

The app is `android/app/build/outputs/apk/release/app-release.apk`. Without these variables the build also works, but it makes `app-release-unsigned.apk`, which no phone installs.

For every new version, raise `versionCode` in `android/app/build.gradle.kts`.

A test build and a release build have different keys. Remove one from the phone before you install the other.

### Remove the address bar

The app shows an address bar until the site says that it trusts the app. Read the fingerprint of your signing key:

```
keytool -list -v -keystore C:\keys\gymnivore.jks -alias gymnivore
```

On Linux or Mac, use `"$HOME/keys/gymnivore.jks"` as the key file. Copy the text after `SHA256:` into `public/.well-known/assetlinks.json`, in place of `REPLACE_WITH_YOUR_SHA256_FINGERPRINT`. It is 32 pairs of letters and numbers with colons in between. Then deploy the site and open the app again.

A test build is signed with another key, so it keeps the address bar. Better leave that key out of the file.

## What the messages mean

| Message | Meaning |
|---|---|
| Offline | No connection. The last numbers stay, with the time they came in |
| From 24 Dec, 18:05 | The numbers are from another day |
| Open Gymnivore | There are no numbers for today. The app was not opened for two weeks, or it has not synced yet, or the token was cancelled |

The numbers change when Gymnivore has synced and the widget has refreshed, so they can be up to half an hour behind. On Android, the refresh button and opening the app get them sooner.

If the widget has the wrong day around midnight, the time zone in the database is not yours. Change it in `app_today()`, at the top of `supabase/schema.sql`, and run that one statement again in the SQL editor of Supabase.
