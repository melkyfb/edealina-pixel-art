# Edealina Pixel Art for Android · Family edition

A standalone Android package reusing the Blood/WASM + Rust/Yew + Three.js game. No URL wrapper, remote code loading, advertisements, analytics, GPS permission or live weather requests. All gameplay assets are available at installation. Auto time uses Edealina's local timezone; weather is manual/offline. Virtual progress stays in the Android app's own local storage. Web and Android saves are separate.

## Build

Requires JDK 17, Android SDK platform 36, build tools 36.0.0, Python 3 and Gradle 8.13. The Android SDK license must be accepted by the developer. The wrapper pins Gradle's distribution checksum. No signing key is checked in.

From `android/`:
```sh
export ANDROID_HOME=/path/to/android-sdk
export JAVA_HOME=/path/to/jdk17
./gradlew :app:assembleDebug :app:bundleRelease
```

- `app/build/outputs/apk/debug/app-debug.apk`: debug-signed test APK, application ID `tech.melky.edealina.test`, can coexist with final release.
- `app/build/outputs/bundle/release/app-release.aab`: **unsigned release** bundle, application ID `tech.melky.edealina`. Configure the owner's upload key and Play App Signing before uploading. Keep key/password out of Git and back them up securely.
- The packaging script verifies that the checked-in website build contains the exact expected scripts and fails on mismatches. Regenerate the web build with the normal Blood-first workflow when updating shared source; then review the Android transformations and rerun both suites. This does not rewrite the published website or service worker.

## Family mode and privacy

Solo is available without sign-in or network. On entering a private room, the app requests the adult's local PIN, created after the device credential is verified. Use a PIN different from the device unlock code; do not share the PIN with children. This is a local responsible-adult control, not independent identity/age verification. The PIN is salted and hashed, with rate limiting; not sent to the server. Gate closes on leaving the room, switching out of the app or process restart. No open lobby. Invite only trusted people. The existing backend accepts generated pseudonyms, virtual position and fixed quick messages; the Android client displays only synthetic participant labels even if other clients submit custom names. IP-derived HMAC limits joins; network providers may have operational logs. Presence and messages expire in ~25 seconds, rooms 90 seconds after last mutation. See [backend](../server/README.md), [privacy draft](PRIVACY-DRAFT.md). Free-tier availability is not guaranteed for public-scale traffic; offline mode remains usable.

## Tests

```sh
# Repository root
python3 -m unittest discover -s android/tests -v
node --test src/*.test.cjs
# Native policy, no Android runtime needed
mkdir -p /tmp/edealina-policy-test
javac -d /tmp/edealina-policy-test android/app/src/main/java/tech/melky/edealina/FamilyPolicy.java android/tests/java/tech/melky/edealina/FamilyPolicyTest.java
java -ea -cp /tmp/edealina-policy-test tech.melky.edealina.FamilyPolicyTest
# Browser-only approximation (mock native bridge and backend; no Android-device or server claims).
# Install playwright in a disposable environment; use the compiled assets folder.
NODE_PATH=/path/to/playwright/node_modules BROWSER_BIN=/path/to/chromium node android/tests/browser-family.cjs
```

Device acceptance before Play submission: cold launch without Internet, five modes and simultaneous touch inputs, camera, orientation, sound, virtual save across process restart, no GPS system permission, no unexpected network requests, parent PIN enrollment/cancel/wrong PIN/lockout, join two private sessions only with adult approval, leave/background revokes, app restart requires reauthorization, credits, and performance at 60/30 fps on representative hardware. Test debug APK on a real phone; debug package is not the Play package. Do not alter Android security protections to sideload unregistered software.

## Store launch checklist

- Create/verify active Google Play developer account; registration and terms/payment must be authorized by the owner.
- Verify package name and developer identity (including Android distribution requirements in Brazil).
- Review target audience including children, no ads/purchases, privacy policy with a confirmed support contact, rating survey, app access (solo without PIN), Data safety disclosures for optional online services and actual operational log retention.
- Confirm service provider terms, quotas and child-oriented usage before distribution; do not claim formal Families compliance without review.
- Generate store graphics from real Android runtime; icon included. Draft listing: **Edealina Pixel Art**. Short: "Explore Edealina em um mundo de aventura 3D com cinco personagens." Full: "Explore as ruas, praças e edifícios estilizados de Edealina, Goiás. Passeie de drone, carro, cavalo, cachorro ou gato; descubra a cidade a qualquer hora, simule clima e neve, e jogue offline. Salas por convite estão disponíveis com autorização dos responsáveis. Sem anúncios, GPS ou chat livre."
- Sign release with upload key, validate bundle, use Play internal testing first. If new personal account, closed test requirements may apply (12 opted-in testers for 14 consecutive days); request production access only once eligible. Do not claim release until Play confirms.
