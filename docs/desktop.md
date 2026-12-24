# Desktop app

CvMaker installs as a regular Mac or Windows app: its own window and icon, no terminal or Node needed.

## How it works

- Built with **Electron**. On launch it starts the same CvMaker server inside the app (`http://localhost:4310`) and shows it in a window.
- **Data** lives in the app's data folder, never inside the app, so updating or reinstalling does not touch it:
  - Mac: `~/Library/Application Support/CvMaker/data`
  - Windows: `%APPDATA%\CvMaker\data`
  Settings → Your data shows the path and has an *Open folder* button.
- **On Mac, closing the window does not quit the app**: it stays in the Dock and keeps checking watched companies. Quit with ⌘Q. On Windows, closing the window quits.
- **File → Open in browser** opens the same app in Chrome or Edge with the same data. Use it for voice mock interviews: browser dictation does not work inside the app.
- An app opened from the Dock does not get the terminal's PATH, so the app reads it from the person's shell on launch to find `claude`, `codex` and `node`.
- Server log: `logs/server.log` in the app's data folder.
- Only one CvMaker can use port 4310. If the web version is open, the app says so.

## Install

Download the installer for your system from the [latest release](https://github.com/luiskacr/CvMaker/releases/latest). Later versions install from the app itself (see [Updates](#updates)).

**Mac:** open `CvMaker-<version>-mac-arm64.dmg` (Apple Silicon) or `…-mac-x64.dmg` (Intel) and drag CvMaker to Applications. The app is not signed with an Apple certificate, so the first time macOS says it cannot verify it: close the dialog, go to **System Settings → Privacy & Security** and choose **Open Anyway**. This is needed only once.

**Windows:** run `CvMaker-<version>-windows-setup.exe`, or unzip `CvMaker-<version>-windows-portable.zip` and open `CvMaker.exe`. If "Windows protected your PC" appears, choose **More info → Run anyway**.

**Requirements:** Google Chrome or Microsoft Edge (for PDFs). For direct AI, an AI program installed and signed in (for example Claude Code).

## Updates

Once a day (it can be turned off in Settings → Updates) CvMaker asks GitHub for the repository's latest release. It sends nothing about the person. When there is a newer version, a notice appears; Settings shows what changed (from the release notes) and, in the desktop app, **Download and install**:

1. The app downloads the release's `SHA256SUMS.txt` and `SHA256SUMS.txt.sig` and checks the signature with the public key it ships (`desktop/update-key.pem`, ed25519). Only the release workflow can sign, with the GitHub secret `CVMAKER_UPDATE_KEY`.
2. It downloads the installer for the computer and checks its SHA-256 against the signed list. Downloads only come from this repository's release URLs.
3. **macOS:** after the app quits, the new `CvMaker.app` replaces the current one (the old one is restored if anything fails) and reopens. **Windows (installed):** the installer runs silently and reopens the app. **Windows portable and Linux:** the release page opens.

Data is never touched. The web version shows the notice and links to the release.

**Signing key:** the private key lives only in the repository secret `CVMAKER_UPDATE_KEY` (and a backup in the maintainer's keychain). `scripts/sign-release.mjs` refuses a key that does not match `desktop/update-key.pem`. To rotate it, ship a version with the new public key signed with the old one first; versions without the new key will need a manual download afterwards.

## Build from source

You need Node 24, internet the first time (dependencies and Electron, about 300 MB) and about 2 GB free.

**Mac, install on this computer:**

```bash
nvm use
npm ci
npm run desktop:install   # builds for this Mac's CPU and copies CvMaker.app to /Applications
```

**Mac, installers to share:**

```bash
npm run desktop:build       # .dmg for this Mac's CPU, in dist-desktop/
npm run desktop:build:all   # .dmg for Apple Silicon and Intel
```

**Windows:**

```powershell
npm ci
npm run desktop:win         # setup .exe and portable .zip (from a Mac, only the .zip)
```

To try a change without installing: `npm run desktop`.

### Why there used to be several CvMaker apps

macOS registers every `.app` it finds, including build folders. Earlier builds produced both Apple Silicon and Intel apps and left their unpacked copies in `dist-desktop/mac/` and `dist-desktop/mac-arm64/`, so Launchpad and Spotlight showed them next to the one in /Applications. The build now targets only this computer's CPU by default and removes (and unregisters) the unpacked copies when it finishes.

If you still see duplicates from an old build:

```bash
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
$LSREGISTER -u dist-desktop/mac/CvMaker.app dist-desktop/mac-arm64/CvMaker.app
rm -rf dist-desktop/mac dist-desktop/mac-arm64
```

### Moving data from the web version

In the web version: Settings → Export all. In the app: Settings → Import .zip (it never overwrites). Or, with the app closed, copy the project's `data/` folder into the app's data folder.

### Technical details

- The server is built in `standalone` mode into `.next-desktop/`, without touching the web version's `.next/`. Prompts are copied next to it.
- `scripts/after-pack.cjs` copies the full server into the app (electron-builder skips `node_modules` in resources).
- Packaging config: `electron-builder.yml`. Window code: `desktop/`. Icon: see [development.md](development.md#app-icon).
- Try other data and another port without touching yours: `CVMAKER_DATA=/path CVMAKER_PORT=4312 /Applications/CvMaker.app/Contents/MacOS/CvMaker`.

## Status

Tested on Apple Silicon Macs. Not tested on Intel Macs, Windows or Linux. Pending: code signing and notarization, and automatic updates.
