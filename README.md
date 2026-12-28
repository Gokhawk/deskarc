# DeskArc

[Türkçe](README.tr.md)

A lightweight, offline focus timer (Pomodoro technique) for Linux (Wayland/X11) and Windows 10/11.
Written with Tauri v2 (Rust), React, TypeScript and Tailwind CSS.

**[Download the latest release](https://github.com/Gokhawk/deskarc/releases/latest)**

![Focus session and short break](docs/timer.png)

## Features

- Adjustable focus, short break and long break lengths; the next session can start automatically
- Tasks, a daily goal, a summary of the last 7 days and total time per task
- Four notification sounds, plus brown noise, rain or library sound while you focus, all synthesized in the app
- Tray icon that shows the remaining time, mini view, dark and light themes, six color palettes
- English and Turkish
- No account and no internet connection needed; your data stays on your computer

| Key | Action |
|---|---|
| Space | Start / Pause |
| R | Reset session |
| S | Skip session or break |
| M | Normal / Mini view |

## Installation

| System | File |
|---|---|
| Windows 10/11 | `DeskArc_1.0.0_x64-setup.exe` |
| Debian 12+, Ubuntu 22.04+ | `DeskArc_1.0.0_amd64.deb` |
| Fedora | `DeskArc-1.0.0-1.x86_64.rpm` |
| Other Linux distributions | `DeskArc_1.0.0_amd64.AppImage` (make it executable with `chmod +x`) |

The packages are for x86_64 and are not signed. If Windows SmartScreen shows a warning, choose "More info" > "Run anyway".
To verify the files, use `SHA256SUMS.txt`: `sha256sum -c --ignore-missing SHA256SUMS.txt`

## Building from source

Both platforms need [Rust](https://rustup.rs) (stable) and Node.js 22+.

### Linux packages

**Arch / CachyOS**
```sh
sudo pacman -S --needed base-devel webkit2gtk-4.1 libayatana-appindicator librsvg gst-plugins-good
```

**Debian / Ubuntu**
```sh
sudo apt install build-essential curl file libssl-dev libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev librsvg2-dev gstreamer1.0-plugins-good
```

**Fedora**
```sh
sudo dnf install @development-tools webkit2gtk4.1-devel openssl-devel \
  libayatana-appindicator-gtk3-devel librsvg2-devel gstreamer1-plugins-good
```

Without `gst-plugins-good` the app runs but has **no sound**: WebKitGTK uses the `autoaudiosink` element
from that package for Web Audio output.

### Windows

- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the "Desktop development with C++" workload
- WebView2 Runtime (included in Windows 11; on Windows 10 the installer downloads it if needed)

### Commands

```sh
npm install
npm run tauri dev                              # development
npm run tauri build                            # all packages for this platform
npm run tauri build -- --bundles deb,rpm       # Linux: only the chosen ones
npm run tauri build -- --bundles nsis          # Windows installer
npm run tauri build -- --no-bundle             # executable only

npm test                                       # frontend tests
cargo test --manifest-path src-tauri/Cargo.toml
```

The output is in `src-tauri/target/release/` and its `bundle/` folder. Build each package on its target
operating system. If the AppImage build fails with a `strip` error on Arch, put `NO_STRIP=true` before the command.
The AppImage takes its GStreamer plugins from the build machine, so `gst-plugins-good` must be installed there for sound.

## Adding a color or a language

- **Color palette:** `src/palettes.json` (shared by the interface and the tray icon), `palette.rs`, the `Palette` type
  in `ipc.ts` and the palette name in `src/lib/i18n.ts`.
- **Language:** interface texts are in `src/lib/i18n.ts`; tray, notification and error texts are in `src-tauri/src/i18n.rs`.
  With the "System" setting, Turkish systems get Turkish and all others get English.

## Platform notes

**Wayland**
- The app opens a native Wayland window. "Always on top" is disabled there because the protocol does not allow it.
  On KDE you can set it from the window menu or with a window rule.
- Running under XWayland brings the setting back: `GDK_BACKEND=x11 deskarc`
- If you see an empty window, `Failed to create GBM buffer` or `Error 71 (Protocol error)` on NVIDIA, put
  `WEBKIT_DISABLE_DMABUF_RENDERER=1` before the command. XWayland on NVIDIA usually needs it.

**System tray**
- Linux uses `StatusNotifierItem`. Clicking the tray icon opens the menu, whose first line is the remaining time.
  The ring icon shows it too.
- GNOME needs the [AppIndicator extension](https://extensions.gnome.org/extension/615/appindicator-support/).
  If the window is hidden, starting the app again brings it back.

**Notifications**
- Linux uses D-Bus (`org.freedesktop.Notifications`), Windows uses Toast. If the notification server does not support
  actions, the notification is shown without buttons.
- On Windows, notifications appear under the name "Windows PowerShell" when the app is run without being installed.

**Sleep:** time spent asleep is not taken from the session; the timer continues where it left off.

## Data

| | Linux | Windows |
|---|---|---|
| Settings | `~/.config/dev.deskarc.timer/settings.json` | `%APPDATA%\dev.deskarc.timer\settings.json` |
| Tasks and history | `~/.local/share/dev.deskarc.timer/data.json` | `%APPDATA%\dev.deskarc.timer\data.json` |

Files are written atomically. A file that cannot be read is not deleted but kept with the extension `.json.corrupt`.
A session still running when you quit is not saved; only completed focus sessions go into the history.

## Architecture

- `src-tauri/src/timer.rs`: pure state machine based on `Instant`
- `src-tauri/src/engine.rs`: owns all state; produces events, tray updates and notifications from a single thread
- `src-tauri/src/{tray,notify,platform,store,model,commands}.rs`: operating system, persistence and command layer
- `src/lib/{audio,noise}.ts`: chimes and ambient sounds synthesized with Web Audio
- `src/views`, `src/components`: interface

## About

Developed with AI assistance (Claude).

[MIT License](LICENSE)
