# Android APK

The `android-apk` workflow (`.github/workflows/android-apk.yml`) builds an installable debug APK on GitHub Actions. It runs on pull requests that touch the mobile app and can be started by hand. Do not build it on a developer machine.

## Get it

Open the workflow run and download the artifact `upex-sapphire-android-debug.apk`. GitHub wraps artifacts in a zip, so unzip it first. From the CLI:

```bash
gh run download <run-id> -n upex-sapphire-android-debug.apk
adb install upex-sapphire-android-debug.apk
```

## Use it

- The JavaScript is inside the APK, so no Metro server is needed.
- Cleartext `http://` is allowed. From the Android emulator the host machine is `http://10.0.2.2:8787`.
- On first launch enter the server address, or open `sapphire://config?server=http://10.0.2.2:8787`.
- Locate elements by the ids in [`test-ids.md`](test-ids.md), which Android exposes as `resource-id`.
