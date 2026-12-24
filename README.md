<div align="center">
  <img src="assets/banner.png" alt="Drift" width="100%" />

  <p><strong>A calm focus timer for your desktop.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1a2a32?style=for-the-badge&logoColor=7DD3FC" alt="Platform" />
    <img src="https://img.shields.io/badge/Made%20with-Rust%20%2B%20Tauri-1a2a32?style=for-the-badge&logo=rust&logoColor=6EE7D8" alt="Rust + Tauri" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1a2a32?style=for-the-badge&logoColor=86EFAC" alt="License" /></a>
  </p>
</div>

---

## Why Drift

- **Calm by design** — a clean timer that stays out of your way.
- **Set time by feel** — drag the ring to pick your focus duration.
- **Smooth & light** — Rust core, Tauri shell, no noise.
- **Stays with you** — tray, always-on-top, and quick keyboard controls.

## Features

- Circular focus timer with a fluid progress ring
- Drag the ring to set time (1–60 minutes)
- Presets: 5 / 15 / 25 / 45 / 60 minutes
- Start, pause, reset — keyboard friendly (`Space`, `R`, `Esc`)
- Soft completion chime (optional)
- Always-on-top toggle
- System tray with quick show/hide and quit
- Settings saved locally
- Reduced-motion friendly UI
- Works on Windows, macOS and Linux

## Install

### Windows

1. Download the latest `Drift` installer/exe from [Releases](https://github.com/synt2x/drift/releases) (when a release is published).
2. Run the app — no setup required for the portable build.

### macOS

1. Install prerequisites: [Rust](https://rustup.rs/) and [Node.js](https://nodejs.org/) (LTS).
2. Build from source (see below), then open the generated app from `src-tauri/target/release/bundle/`.

### Linux

1. Install prerequisites: [Rust](https://rustup.rs/) and [Node.js](https://nodejs.org/) (LTS).
2. Install Tauri system dependencies (Debian/Ubuntu):

```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libgtk-3-dev libayatana-appindicator3-dev
```

3. Build from source (see below), then run the generated bundle from `src-tauri/target/release/bundle/`.

## Build from source

```bash
git clone https://github.com/synt2x/drift.git
cd drift
npm install
npm run tauri dev
```

Release build:

```bash
npx tauri build
```

The built app/bundles will be in `src-tauri/target/release/bundle/`.

## Shortcuts

| Key | Action |
|---|---|
| `Space` | Start / pause |
| `R` | Reset |
| `Esc` | Close settings |
| `Arrow keys` | Adjust time by 1 minute (when the ring is focused) |

## Project structure

```text
src/            React UI (ring timer, settings, controls)
src-tauri/      Rust backend (commands, settings, tray, timer logic)
assets/         Banner and visuals
```

## Notes

- Drift keeps data local. Settings are stored in your system config directory.
- The timer runs in the UI for smooth animation; Rust handles persistence and window/tray behavior.
- Rust core is checked with `cargo fmt`, `cargo clippy -- -D warnings`, and `cargo test`.

## License

[MIT](LICENSE) — made by [synt2x](https://github.com/synt2x)
