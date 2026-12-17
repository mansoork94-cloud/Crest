---
trigger: always_on
---

# Mobile App Parity: Android & iOS

This repository maintains **two** native/mobile app targets under `mobile/`:
- **Android**: `mobile/android/` (Kotlin + Jetpack Compose)
- **iOS**: `mobile/ios/` (Expo + React Native + TypeScript)

## Rule
Whenever the user asks for any feature, UI design, bug fix, or behavior change in the mobile app (unless they explicitly specify Android-only or iOS-only):
1. Implement the equivalent change in **both** `mobile/android/` and `mobile/ios/`.
2. Keep data payloads, API contracts, role filters, validation rules, and visual design consistent across both platforms (using `CrestModalDialog` / `CrestDialogFooter` on Android and `CrestModalShell` / `CrestModalFooter` on iOS, following `.agents/rules/sub-window-modal-design.md`).
3. Sync all edited files from both `mobile/android/` and `mobile/ios/` to `C:\Users\asus\Desktop\CREST-INFRATECHME.com` (using `Copy-Item -LiteralPath`).
4. Verify each platform honestly with the available tooling on this machine (e.g., Gradle `:app:compileDebugKotlin` / `:app:assembleRelease` for Android; `tsc --noEmit` for iOS when `node_modules` is present, and clearly note if iOS native build/typecheck was not run because of missing `node_modules` or macOS/EAS).
