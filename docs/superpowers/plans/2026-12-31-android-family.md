# Edealina Android Family Implementation Plan
> **For agentic workers:** Use executing-plans and test-drive each task.
**Goal:** build an offline-capable Android family edition and verify APK/AAB readiness.
**Architecture:** Keep public web artifact immutable; deterministic packaging transforms the known scripts into a restricted Android variant, plus a native WebView host.
**Tech Stack:** Java, Android Gradle Plugin, API 36, Python 3, Blood/WASM, Three.js.
**Spec:** docs/superpowers/specs/2026-12-31-android-family-design.md

## Global constraints
No GPS permission, live climate service, ads, analytics or remote navigation; no network multiplayer without native adult approval. No production deployment or secrets in git.

## Review focus
- Fresh setup, wrong PIN, cancellation, revocation after background or leaving.
- Browser build and packaged family assets must not share real GPS or resume coordinates.
- No arbitrary aliases from remote participants; no free chat.
- Offline first launch, touch/mode/weather and resume.
- No release signature claim before signed build verification.

## Tasks
- [x] Test fail-closed asset generation and family policy; implement local save and restricted multiplayer.
- [x] Create Android host and native gate, test permissions/endpoint and lifecycle.
- [x] Build debug APK + unsigned release AAB, inspect manifest.
- [ ] Run actual Android device test (ADB found no devices; browser approximation passed).
- [x] Record store listing, privacy/credits draft, review and account blocker.
- [ ] Publish only after device test, active account, policy review, signing and approval.
