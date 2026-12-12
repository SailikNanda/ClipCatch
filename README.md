<div align="center">

<img src="docs/logo.png" width="88" alt="ClipCatch logo" />

# ClipCatch

**Every copy, one keystroke away.**

A local-first clipboard manager for Windows 10/11 — instant search, a keyboard-first
Quick Access overlay, a Secret Firewall, and optional Gemini-powered titles.

<p>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-1C1917?style=flat-square&amp;logo=windows&amp;logoColor=white" />
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=0A0F15" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-EA580C?style=flat-square&amp;logo=rust&amp;logoColor=white" />
  <img alt="License MIT" src="https://img.shields.io/badge/License-MIT-1C1917?style=flat-square" />
  <img alt="Local-first" src="https://img.shields.io/badge/Local--first-1C1917?style=flat-square" />
</p>

<p>
  <a href="../../releases/latest">
    <img src="https://img.shields.io/badge/-Download%20for%20Windows-1C1917?style=for-the-badge&amp;logo=windows&amp;logoColor=white" alt="Download ClipCatch for Windows" />
  </a>
  <a href="#build-from-source">
    <img src="https://img.shields.io/badge/-Build%20from%20source-57534E?style=for-the-badge&amp;logo=rust&amp;logoColor=white" alt="Build ClipCatch from source" />
  </a>
</p>

<sub>No account. No telemetry. No cloud required.</sub>

</div>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/dashboard-light.png" />
    <img src="docs/screenshots/dashboard-light.png" alt="ClipCatch dashboard" width="100%" />
  </picture>
</p>

<p align="center"><sub>The ClipCatch dashboard — dark and light themes</sub></p>

## Why ClipCatch?

Your clipboard is one of the most revealing logs on your computer: snippets of code,
addresses, tokens, screenshots, passwords from a hurried copy-paste. Most clipboard
managers send that history to a server or bury it in a subscription.

ClipCatch takes the opposite approach.

- **Local by default.** Your history lives in a SQLite database on your PC. There is no
  account, no sync service, and no telemetry.
- **Keyboard first.** `Alt+V` opens Quick Access over any app. Type, arrow, `Enter`.
- **Calm by default.** A clean, quiet interface, a tray-first workflow, and a capture
  pause switch for when you do not want to be recorded.
- **Useful AI, optional AI.** Local rules title most clips. Gemini can polish the rest,
  but the Secret Firewall blocks credentials before anything is sent.

## Features

| | Feature | What it does |
|---|---|---|
| ⚡ | **Quick Access** | Press `Alt+V` anywhere. Search, filter, and paste without leaving the keyboard. |
| 🔒 | **Local-first library** | SQLite WAL + FTS5, media on disk, no account and no sync. |
| 🛡️ | **Secret Firewall** | Detects common credentials, masks them in the UI, and blocks them from cloud titling by default. |
| 🧠 | **Smart titles** | Local heuristic titles first; optional Gemini titles when you want them. |
| 🖼️ | **More than text** | Captures text, HTML, links, code, images, and file groups. |
| 🔎 | **Instant search** | Full-text search across titles, content, source apps, and tags. |
| 📌 | **Pins, tags, filters** | Keep the important things close; filter by type, source, tag, or secret. |
| 💾 | **Encrypted backup** | Export an AES-256 ZIP with clip rows, tags, media, pins, and copy counts. |

## Screenshots

<p align="center">
  <img src="docs/screenshots/overlay-light.png" alt="ClipCatch Quick Access overlay" width="620" />
</p>

<p align="center"><sub>Quick Access — search, filter, and paste without leaving the keyboard</sub></p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/settings-ai.png" alt="ClipCatch AI settings" />
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings-privacy.png" alt="ClipCatch privacy settings" />
    </td>
  </tr>
  <tr>
    <td align="center"><sub>Optional Gemini titling</sub></td>
    <td align="center"><sub>Secret Firewall and data controls</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/onboarding-light.png" alt="ClipCatch first-run storage setup" width="100%" />
</p>

<p align="center"><sub>First run — choose where your history lives, then start capturing</sub></p>

## Privacy by default

> [!IMPORTANT]
> ClipCatch does not upload your clipboard history. The only outbound requests are
> optional Gemini API calls for model discovery and non-secret titling. API keys are
> stored in Windows Credential Manager, not in the repository or config file.

### Secret Firewall

The Secret Firewall runs locally before a clip is stored or sent to an AI model.

| Signal | Examples | Default behavior |
|---|---|---|
| API keys | Gemini, OpenAI, Groq, GitHub, AWS, Stripe, npm | Masked + blocked from cloud |
| Tokens | JWTs, GitHub, Slack, Bearer, Google OAuth | Masked + blocked from cloud |
| Passwords | Literal `password`/`secret`/`api_key` assignments | Masked + blocked from cloud |
| Private keys | PEM private-key blocks | Masked + blocked from cloud |
| Connection strings | PostgreSQL, MongoDB, MySQL, Redis, MSSQL | Masked + blocked from cloud |
| Password managers | 1Password, Bitwarden, KeePassXC, Keeper, Dashlane, RoboForm | Skipped when the clipboard exposes a password-manager format |

The cloud policy can be set to **block** (default) or **metadata-only**. You can also
disable AI entirely and keep every title local.

### Where your data lives

| Data | Default location |
|---|---|
| Settings | `%LOCALAPPDATA%\ClipCatch\config.json` |
| Clips + metadata | `<storage>\clipcatch.db` |
| Images and thumbnails | `<storage>\media\images`, `<storage>\media\thumbs` |
| Backups | `<storage>\backups` |
| Gemini API key | Windows Credential Manager |

`<storage>` defaults to `%LOCALAPPDATA%\ClipCatch\data` on a fresh install. The first-run
screen lets you choose any folder, and **Settings → General → Storage** can change it
later. Changing storage copies the database, media, and backups to the new folder; the
old folder is left untouched.

You can also force a storage root with the `CLIPCATCH_STORAGE_ROOT` environment variable.

## How it works

```mermaid
flowchart LR
    A[Windows clipboard] --> B["Native listener<br/>140 ms debounce"]
    B --> C{Secret Firewall}
    C -->|safe or secret| D[(SQLite WAL<br/>+ FTS5)]
    D --> E[React dashboard]
    D --> F[Quick Access overlay]
    D --> G[AI title worker]
    G -. optional .-> H[Gemini API]
    I[Windows Credential Manager] --> G
    D --> J[ZIP backup]
```

The clipboard listener is native Win32 code, debounced to avoid duplicate events. The
database uses WAL mode and FTS5 for fast search. The overlay and dashboard share the same
Rust IPC surface. AI titling is a background worker and never blocks capture.

## Quick start

1. Download the latest Windows installer from **[Releases](../../releases/latest)**.
2. Run `ClipCatch_0.1.2_x64-setup.exe` (or the `.msi` if you prefer).
3. On first launch, keep the recommended storage folder or choose your own.
4. Copy something, press `Alt+V`, select a clip, and press `Enter`.

> [!NOTE]
> The current installers are unsigned, so Windows SmartScreen may show a warning.
> Choose **More info → Run anyway** if you trust the build. Code signing is on the
> roadmap.

### Automatic updates

Installed copies check GitHub Releases in the background. When a newer version is
published, an **Update available** action appears in the sidebar and in
**Settings → About**; clicking it downloads the signed installer and restarts
ClipCatch. See [docs/RELEASING.md](docs/RELEASING.md) for the release process and
signing-key policy.

> [!NOTE]
> Install one release that includes the updater manually. Builds from before that
> release cannot update themselves.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+V` | Open Quick Access from any app (customizable) |
| `↑` / `↓` | Move the selection |
| `Enter` | Paste the selected clip into the previous app |
| `Shift+Enter` | Copy the selected clip without pasting |
| `Esc` | Clear the overlay search or close Quick Access |
| `Ctrl+K` | Focus search on the dashboard |
| `/` | Focus search on the dashboard |
| `Ctrl+,` | Open Settings |
| `Enter` | Copy the selected clip in the dashboard |

## Build from source

### Prerequisites

- Windows 10 or 11 (x64)
- [Node.js](https://nodejs.org/) 20 or newer
- [Rust](https://www.rust-lang.org/tools/install) stable with the MSVC toolchain
- Microsoft C++ Build Tools
- WebView2 (included with Windows 11; install the Evergreen runtime on Windows 10 if needed)

### Development

```powershell
npm install
npm run tauri dev
```

Vite serves the UI at `http://localhost:1420`; Tauri opens the desktop window and
connects to the Rust backend.

### Production build

```powershell
npm run build
npm run tauri build
```

The installers are written to:

```
src-tauri/target/release/bundle/nsis/
src-tauri/target/release/bundle/msi/
```

### Tests

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
npm run build
```

The Rust suite covers classification, dedupe, search, tags, schema bootstrapping, and
Gemini response parsing. The frontend build runs the TypeScript compiler before Vite.

## Project structure

```
clipcatch/
├─ src/                    React frontend
│  ├─ dashboard/           Library, list, inspector, sidebar
│  ├─ overlay/             Alt+V Quick Access
│  ├─ settings/            General, AI, privacy, about
│  ├─ onboarding/          First-run storage picker
│  ├─ components/          Shared UI primitives
│  └─ lib/                 API bridge, store, types, mock data
├─ src-tauri/
│  ├─ src/
│  │  ├─ clipboard/        Native listener, extractor, exclusions
│  │  ├─ classifier/       Local rules + Gemini client
│  │  ├─ db/               Schema, FTS5 queries, retention
│  │  ├─ backup.rs         ZIP export/import
│  │  ├─ config.rs         Paths, settings, keyring
│  │  ├─ commands.rs       Tauri IPC surface
│  │  └─ lib.rs            App startup and window wiring
│  ├─ icons/
│  └─ tauri.conf.json
├─ docs/                   Logo and screenshots
├─ qa/                     QA scripts and captures
├─ LICENSE
└─ README.md
```

## Tech stack

| Layer | Choice |
|---|---|
| Desktop shell | [Tauri 2](https://tauri.app/) |
| Backend | Rust, `windows-sys`, `arboard` |
| Database | SQLite (`rusqlite`, WAL, FTS5) |
| Frontend | [React 19](https://react.dev/), TypeScript, Vite 7 |
| Styling | Tailwind CSS 4, Inter, JetBrains Mono |
| State | Zustand |
| AI | Gemini REST API (optional) |
| Secrets | Windows Credential Manager via `keyring` |

## Configuration

| Setting | Default | Notes |
|---|---|---|
| Storage folder | `%LOCALAPPDATA%\ClipCatch\data` | First-run picker; copied on change |
| Quick Access | `Alt+V` | Customizable in Settings |
| Capture | On | Pause from the tray or header |
| Secret cloud policy | `block` | `metadata_only` is optional |
| Retention | Keep forever | 7 days to 1 year |
| Autostart | On | Toggle in Settings |
| Start minimized | Off | Launch quietly to the tray |
| Theme | Light | Dark and system themes supported |
| AI | Optional | Add a Gemini key in Settings → AI & Gemini |

### Backup and restore

Open **Settings → Privacy & Data**, set a backup password, then export. The archive is an
AES-256 encrypted ZIP containing a manifest with clip rows, tags, and media files. The password
is required to export and cannot be recovered, so store it somewhere safe. Re-importing
into another storage folder deduplicates matching clips, re-scans imported text for secrets, and
preserves pins and copy counts.

## Roadmap

- [x] Native Windows clipboard capture with dedupe
- [x] SQLite FTS5 search and filters
- [x] Quick Access overlay with keyboard navigation
- [x] Secret Firewall with local masking
- [x] Optional Gemini titling with fallback model
- [x] First-run storage picker and storage migration
- [x] AES-256 encrypted backup and restore
- [ ] Code signing for installers
- [ ] Portable mode
- [ ] Additional AI providers
- [x] Automatic updates

## Contributing

Issues and pull requests are welcome. Before opening a PR:

```powershell
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

Keep changes focused, add tests for backend behavior, and include a screenshot for UI
changes. For security issues, read [SECURITY.md](SECURITY.md) and use GitHub's private
security advisory instead of a public issue: **[Report a vulnerability](../../security/advisories/new)**.

## License

ClipCatch is released under the **MIT License**. See [LICENSE](LICENSE) for the full text.

MIT is a permissive license: you can use, modify, and distribute ClipCatch, including
commercially, as long as the copyright and license notice are preserved.

## Acknowledgements

Built with [Tauri](https://tauri.app/), [Rust](https://www.rust-lang.org/),
[React](https://react.dev/), [SQLite](https://www.sqlite.org/),
[Lucide](https://lucide.dev/), [Inter](https://rsms.me/inter/), and
[JetBrains Mono](https://www.jetbrains.com/lp/mono/). Optional titles use the
[Gemini API](https://ai.google.dev/).

<div align="center">
  <br />
  <sub>Built with Tauri, Rust, and React. Your clipboard stays yours.</sub>
  <br /><br />
  <sub>If ClipCatch saves you a few seconds a day, a ⭐ helps other people find it.</sub>
</div>
