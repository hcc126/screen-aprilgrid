# Screen AprilGrid

[![Build](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml/badge.svg)](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml)

[中文](README_zh.md) | English

![Screen AprilGrid running in Electron](docs/screenshots/screen-aprilgrid.png)

Screen AprilGrid is a cross-platform Electron application that displays a
pixel-aligned `6 x 6` AprilGrid. It uses AprilTag `36h11` IDs 0 through 35 in
row-major order with a tag spacing ratio of `0.30`, and can export a
Kalibr-compatible target YAML when that format is needed.

The same frontend can still run as a local static page. Browser mode requires no
server or network connection. Electron mode adds a dedicated application window,
a native save dialog, window-level fullscreen, and multi-display information.

## Development

Node.js `22.12.0` or newer is required. With nvm:

```bash
nvm use
npm install
npm start
```

You can also open `src/renderer/index.html` directly in a browser. Both modes use
the same AprilGrid calculations and rendering code.

## Usage

Enter the active display width and switch to fullscreen. Measure the outer black
edge of any displayed tag with a ruler or caliper, enter the measurement, and
save the Kalibr target YAML. A measured tag size takes precedence over the size
estimated from display width and current display-mode pixels.

Display APIs cannot reliably report a panel's physical width and may not expose
its hardware-native resolution under scaled display modes. The detected pixel
width therefore remains editable.

Auto-fit can produce different tag sizes in a normal window and in fullscreen.
The application records the latest stable fullscreen output; after leaving
fullscreen, the output mode reads `最近全屏` and YAML still uses that fullscreen
size. Moving to another display clears the old physical-width and measured-tag
values. Resolution, scale, or rotation changes also invalidate the old measured
tag value.

## Browser And Desktop Modes

| Capability | Browser | Electron |
| --- | --- | --- |
| YAML output | Browser download | Native Save As dialog |
| Fullscreen | Web Fullscreen API | Window fullscreen with `F11` and `Esc` |
| Display data | `window.screen` and DPR | Display size, scale factor, and display-change events |
| Runtime | Installed browser | Bundled, fixed Chromium version |

The renderer has no Node.js access. The preload bridge exposes only YAML saving,
fullscreen control, and display information. The main process validates IPC
arguments and blocks new windows, external navigation, and permission requests.
Desktop resources are served through a restricted custom protocol instead of
`file://`. Release packages disable `RunAsNode`, `NODE_OPTIONS`, and extra file
protocol privileges, and enable ASAR integrity validation.

## Project Layout

```text
screen_aprilgrid/
├── src/
│   ├── main/main.cjs
│   ├── preload/preload.cjs
│   ├── renderer/
│   │   ├── index.html
│   │   ├── styles.css
│   │   └── app.js
│   └── shared/core.js
├── assets/
├── scripts/generate-icons.cjs
├── tests/
│   ├── core.test.cjs
│   ├── static-page.smoke.cjs
│   ├── electron.smoke.cjs
│   └── fixtures/static-page-main.cjs
├── package.json
└── package-lock.json
```

## Verification

```bash
npm run check
npm run test:static
npm run test:electron
npm run test:electron:desktop
```

The first command runs syntax checks and unit tests. The static-page smoke test
loads `src/renderer/index.html` without a preload bridge and verifies the browser
fallback. `npm run test:electron` launches the Electron application and verifies
the preload bridge, target rendering, IPC, and fullscreen state; it is safe to
run under `xvfb-run` on a headless Linux CI host. The desktop variant additionally
checks native fullscreen geometry and `Escape` handling, so run it in a real
Linux, Windows, or macOS desktop session before a release or after changing
fullscreen and display behavior.

Regenerate the deterministic application icons with `npm run icons`.

## Packaging

Build on the corresponding host operating system:

```bash
npm run dist:linux   # AppImage and .deb
npm run dist:win     # NSIS .exe installer
npm run dist:mac     # .dmg and .zip
```

Artifacts are written to `dist/`. The repository workflow
`.github/workflows/screen-aprilgrid-build.yml` builds unsigned packages on
Windows, macOS, and Linux when run manually or when a `v*` tag
is pushed. Packaging commands build files only; the workflow uploads them as
GitHub Actions artifacts, so they do not require a GitHub publishing token.

Public distribution should add Windows code signing and macOS Developer ID
signing and notarization. Unsigned packages are suitable for testing but may
trigger operating-system warnings.

## Calibration Notes

Every AprilTag contains `8 x 8` modules. Tag modules and the `0.30` inter-tag gap
are kept on integer device-pixel boundaries, and Chromium page zoom is fixed at
100 percent. Use the same fullscreen state, display mode, system scale, and
physical display for measurement and capture.

This screen target is useful for checking Kalibr detection, recording, and
calibration workflows, and for preliminary calibration. A measured, matte,
rigid printed target remains preferable for final stereo and camera-IMU
calibration.
