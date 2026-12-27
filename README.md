<div align="center">

# Gymnivore

**Your training and your food in one app, on your own server.**

It tells you the next weight for every set, estimates calories from a photo, and works without signal in the gym.

[**Try the demo**](https://gymnivore.vercel.app) (no account needed) · [Set up your own](#set-up-your-own) · [Android app](#android-app)

[![CI](https://github.com/mrayyan6/gymnivore/actions/workflows/ci.yml/badge.svg)](https://github.com/mrayyan6/gymnivore/actions/workflows/ci.yml)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue.svg)](LICENSE)

<img src="docs/images/demo.gif" width="300" alt="A short tour: ticking off sets, a moving exercise drawing, adding a meal in words, asking the coach, and the weekly progress">

</div>

| Today | Food | Progress | Exercise |
|---|---|---|---|
| <img src="docs/images/today.png" width="200" alt="Today screen with the sets done for each muscle and the next exercise with its weight and reps"> | <img src="docs/images/food.png" width="200" alt="Food screen with the calories and protein left today and buttons to add food"> | <img src="docs/images/progress.png" width="200" alt="Progress screen with the calories of each day of the week as bars, and the workouts done"> | <img src="docs/images/exercise.png" width="200" alt="Exercise page with a drawing of the movement and the steps"> |

## Why one app

Gym apps do not know what you ate, and food apps do not know what you lifted. Here they work together. Add a bike ride and your calorie target goes up that day. Hit the top of your rep range and the next session gets heavier.

## What it does

**Training**

- The weight and reps to aim for in each set, worked out from your last sessions, with the reason next to it
- One tap to log a set, or type it, for example `3x10 at 20`
- A moving drawing of each exercise, with steps, common mistakes and a video
- A goal for each month, such as more abs, that leaves your normal plan alone

**Food**

- Take a photo or describe a meal, and get calories with a likely range instead of one number that looks exact
- Search, your own dishes, and a barcode scanner (**still being tested**, so compare the numbers with the packet)
- Calories, protein, carbs and fat for each day and week

**On your phone**

- Saves on the phone first and syncs later, so bad signal never stops you
- Android home screen widget, workout reminders, and steps and workouts from Samsung Health
- An iPhone widget through the free app Scriptable
- A food only mode that hides the gym part

**AI, on your terms**

- An AI coach that suggests changes. Nothing changes until you approve it
- Weights, sets and targets are worked out by normal code, not by AI
- Your own free keys, or no AI at all

## How it compares

There are other good open source trackers. This is what each README says, checked on 27 December 2026.

| | Gymnivore | [GymCoach](https://github.com/gymcoach-app/gymcoach) | [Lyftr](https://github.com/Cawlumm/lyftr) |
|---|:---:|:---:|:---:|
| Workout log that works offline | Yes | Yes | Yes |
| Food log | Yes | Not listed | Yes |
| Calories from a photo | Yes | Not listed | Not listed |
| AI coach | Yes | Yes | Not listed |
| Android home screen widget | Yes | Not listed | Not listed |
| Steps from Samsung Health | Yes | Not listed | Not listed |
| Apple Health | Not yet | Import a file | Not listed |
| Setup with Docker | No, Supabase and Vercel | Yes | Yes |
| AI on your own computer | No | Yes | Not listed |
| Languages | English | 11 | 2 |

**Pick GymCoach** if you want Docker, a local AI model or ready made programs such as 5/3/1. **Pick Lyftr** if you want the simplest setup and over 800 exercises. **Pick this one** if you want food and training to work together.

## Try it on your computer

You need [Node.js](https://nodejs.org) 24, or 22.22 and newer in the 22 line.

```sh
git clone https://github.com/mrayyan6/gymnivore.git
cd gymnivore
npm ci
npm run dev
```

Open http://localhost:5173/?demo (with `?demo` at the end). It needs no login, no keys and no database. The history and the AI answers are samples, your entries stay in your browser, and the demo starts again each day. It stays on in that browser tab, so open a new tab to leave it.

To put the demo online yourself, run `npm run build:demo` and host the `dist` folder. A normal build has no demo in it.

## You need your own AI keys

This project comes without AI keys. Each copy uses the keys of the person who runs it.

| Key | Where to get it | Used for |
|---|---|---|
| `GROQ_API_KEY` | https://console.groq.com/keys | Coach, monthly goals, plan changes, meal ideas, new exercises, and set notes the app cannot read by itself. Also the backup for everything in the row below |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) | Food from photos and words, recognising gym machines, and reading screenshots of a workout |

**With one key only:** Groq alone covers every AI feature. Gemini alone covers only its own row.

**With no keys:** you can still log workouts, get next weights, change the plan by hand, pick a monthly goal, search food, scan barcodes, type in food, and use the widget and sync. The features in the table show a message that the AI is not available. Adding an exercise that is not in the built in list also needs the AI.

**Where to put them:** in your Vercel project, under Settings, Environment Variables (step 3 below). If you change a key, redeploy.

**Keep them secret:**

- The keys stay on the server. The browser never gets them.
- Never give them a name that starts with `VITE_`. Everything with that start is built into the public website.
- Never commit them. Git already ignores `.env` files here.

**Before you use the free tiers:**

- They have limits, and the limits change. The app also stops at a daily number of AI calls, set in `claim_ai_call` in `supabase/schema.sql`.
- On the free tier of Gemini, Google can use what you send to improve its products, and people may read it. So keep faces, names and other personal things out of photos and text.
- Google asks you to be 18 or older to use the API. Other rules apply in the European Economic Area, Switzerland and the United Kingdom. Read the current [Gemini API terms](https://ai.google.dev/gemini-api/terms).

## Set up your own

You need free accounts at [Supabase](https://supabase.com) and [Vercel](https://vercel.com), and an authenticator app on your phone, such as Google Authenticator. Menu names in the dashboards can change a little over time.

### 1. Database

The database is Postgres on Supabase. A plain Postgres server is not enough, because the app also uses the login and the photo storage of Supabase.

1. Make a new, empty Supabase project.
2. Open `supabase/schema.sql` in an editor. Find `app_today()` near the top and replace `UTC` with your time zone, for example `Europe/Berlin`. It decides when a new day starts for the widget and the AI limits.
3. In Supabase, open **SQL Editor**, paste the whole file and press **Run**. Run it only once. A second run stops with "already exists".
4. Copy the project URL and the publishable key. Both are in the **Connect** window of your project. The keys are also under **Settings, API Keys**. Do not use the secret key.

### 2. Login

1. Under **Authentication**, in the sign in settings, switch **off** "Allow new users to sign up". Otherwise anybody who finds your site can make an account and use up your AI quota.
2. Under **Authentication, Users**, add an account for yourself with an email and a password. If you are asked, choose to confirm the user automatically, because the app has no page for confirmation emails.
3. Check that the authenticator app (TOTP) is on in the multi factor settings of **Authentication**. New projects have it on. The app asks every account to set it up at the first sign in.

### 3. Website

1. Fork this repository, then import your fork at https://vercel.com/new.
2. Add four environment variables:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `GEMINI_API_KEY` | Your Gemini key |
   | `GROQ_API_KEY` | Your Groq key |

3. Deploy, open the site and sign in with the account from step 2.
4. On your phone, open the site in the browser and choose Install or Add to Home Screen.

If you change a variable later, redeploy. The two `VITE_` values are built into the site.

### 4. Fingerprint sign in (optional)

Passkeys let you sign in with a fingerprint or face. Supabase still calls them experimental.

1. In Supabase, open **Authentication, Passkeys** and turn them on.
2. Set the Relying Party ID to your domain, such as `your-site.vercel.app`, and the origin to the full address, such as `https://your-site.vercel.app`. Do this when your domain is final, because saved passkeys stop working if it changes.
3. In the app, open Settings, Fingerprint sign in, and add the device.

### Working on the code

Copy `.env.example` to `.env` and fill in the two `VITE_` values. Then `npm run dev` uses your real database.

`npm run dev` does not run the server functions in `api`, so real AI answers only come from the deployed site. Use `?demo` for sample answers.

## Android app

The website works without it. The Android app adds the widget, the reminders and Samsung Health. Reading Samsung Health needs Android 14 or newer.

You need JDK 21 and the Android SDK with platform 36 and build tools 36.0.0, and `ANDROID_HOME` has to point to the SDK.

### Change this first

- `android/app/src/main/res/values/strings.xml`: put the address of your site in place of `https://gymnivore.example.com`, in **two** places: `site` and `asset_statements`. Leave out the slash at the end.
- `public/.well-known/assetlinks.json`: put in the SHA-256 fingerprint of your signing key, then redeploy the site. Without it the app works, but shows an address bar.

Keep the package name `com.mrayyan6.gymnivore`, because the website links to the app by that name.

### Debug build

Windows (PowerShell):

```powershell
cd android
.\gradlew.bat assembleDebug
```

Linux or Mac:

```sh
cd android
chmod +x gradlew
./gradlew assembleDebug
```

The app is then in `android/app/build/outputs/apk/debug`.

### Signed build

Make a key once. Keep it outside this folder and make a copy of it, because an update only installs over an app signed with the same key.

```sh
keytool -genkeypair -v -keystore gymnivore.jks -alias gymnivore -keyalg RSA -keysize 4096 -validity 10000
keytool -list -v -keystore gymnivore.jks -alias gymnivore
```

The second command shows the SHA256 fingerprint for `assetlinks.json`.

Windows (PowerShell), inside `android`:

```powershell
$env:GYMNIVORE_KEYSTORE = "C:\keys\gymnivore.jks"
$env:GYMNIVORE_KEY_ALIAS = "gymnivore"
$env:GYMNIVORE_KEYSTORE_PASSWORD = (Get-Credential -UserName key -Message "Password of the key file").GetNetworkCredential().Password
$env:GYMNIVORE_KEY_PASSWORD = $env:GYMNIVORE_KEYSTORE_PASSWORD
.\gradlew.bat assembleRelease
```

Linux or Mac (bash or zsh), inside `android`:

```sh
export GYMNIVORE_KEYSTORE="$HOME/keys/gymnivore.jks"
export GYMNIVORE_KEY_ALIAS=gymnivore
printf "Password of the key file: "; read -rs GYMNIVORE_KEYSTORE_PASSWORD; echo
export GYMNIVORE_KEYSTORE_PASSWORD
export GYMNIVORE_KEY_PASSWORD="$GYMNIVORE_KEYSTORE_PASSWORD"
./gradlew assembleRelease
```

The app is then in `android/app/build/outputs/apk/release`.

[widgets/README.md](widgets/README.md) explains how to connect the widget with a token, on Android and on iPhone. Reminders and Samsung Health use the same token, so set up the widget first.

For iPhone, change `SITE` at the top of `widgets/scriptable/Gymnivore.js` to the address of your site and redeploy, because the app gives that script to the phone.

## Make it yours

- **Plan and equipment:** `src/data/basePlan.ts` has an example week and an example gym. A new account starts with these, so change them before your first sign in. Later you can change both in the app.
- **Foods:** `src/data/foods.ts` has the built in list. The values come from [USDA FoodData Central](https://fdc.nal.usda.gov) and common reference values, so treat them as averages. You can also save your own foods in the app.

## How it is built

React, TypeScript, Vite, Tailwind and Dexie for the web app, Supabase for login and data, Vercel functions for the AI, and Kotlin for Android.

| Folder | What is in it |
|---|---|
| `src/screens` | The pages of the app |
| `src/rules` | Next weights, goals, calories and other calculations |
| `src/data` | Exercises, foods, the example plan, import and export |
| `src/lib` | Login, local database and sync |
| `src/ai` | What the app sends to the AI and what may come back |
| `api` | Server functions: AI, widget, steps and workouts |
| `supabase` | The database in one file, and its tests |
| `android` | The Android app |
| `widgets` | The iPhone widget and the widget guide |

**Sync:** Every change is saved on the device first and put in a waiting list. When there is internet, the app sends the waiting changes to Supabase and then fetches what changed there. A change that is still waiting on the device wins over the copy on the server.

**Checks:**

```sh
npm test
npm run typecheck
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) if you want to help.

## Good to know

- This is not medical advice. Ask a doctor before you start if you have an injury or a health problem.
- Calories from a photo are estimates and can be far off. The app shows a likely range, and you can correct every number.
- Products from the barcode scanner come from [Open Food Facts](https://world.openfoodfacts.org), a database filled in by volunteers. It is available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Licence

[AGPL-3.0](LICENSE): you may use, change and share this project, but if you share it, or let other people use your changed version over the internet, you must give them the source code under the same licence.

Made by [Muhammad Rayyan Masroor](https://rayyanmasroor.com).
