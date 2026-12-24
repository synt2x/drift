<div align="center">
  <img src="assets/banner.png" alt="Drift" width="100%" />

  <p><strong>A calm focus timer for your desktop.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Windows-1a2a32?style=for-the-badge&logoColor=7DD3FC" alt="Platform" />
    <img src="https://img.shields.io/badge/Made%20with-Rust%20%2B%20Tauri-1a2a32?style=for-the-badge&logo=rust&logoColor=6EE7D8" alt="Rust + Tauri" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1a2a32?style=for-the-badge&logoColor=86EFAC" alt="License" /></a>
  </p>
</div>

---

## Why Drift

- **Calm by design** — a clean timer that stays out of your way.
- **Set time by feel** — drag the ring to pick your focus duration.
- **Smooth & light** — Rust backend, Tauri shell, no noise.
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

## Shortcuts

| Key | Action |
|---|---|
| `Space` | Start / pause |
| `R` | Reset |
| `Esc` | Close settings |
| `Arrow keys` | Adjust time by 1 minute (when the ring is focused) |

## Build

```bash
npm install
npm run tauri dev
```

Release build:

```bash
npx tauri build --no-bundle
```

## Project structure

```text
src/            React UI (ring timer, settings, controls)
src-tauri/      Rust backend (commands, settings, tray, timer logic)
assets/         Banner and visuals
```

## Notes

- Drift keeps data local. Settings are stored in your system config directory.
- The timer runs in the UI for smooth animation; Rust handles persistence and window/tray behavior.

## License

[MIT](LICENSE) — made by [synt2x](https://github.com/synt2x)
