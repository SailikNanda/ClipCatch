# Releasing ClipCatch

ClipCatch uses the Tauri updater and GitHub Releases. The `Release` workflow builds
the NSIS installer, MSI, updater signatures, and `latest.json`, then publishes them
as a GitHub Release. Installed copies check:

```text
https://github.com/SailikNanda/ClipCatch/releases/latest/download/latest.json
```

## Release steps

1. Bump every version reference at once:

   ```powershell
   npm run bump -- 0.1.2
   ```

2. Build and test locally:

   ```powershell
   npm run build
   cargo test --manifest-path src-tauri/Cargo.toml
   ```

   To produce a full signed installer locally, run:

   ```powershell
   npm run build:release
   ```

   This loads the updater key from `%USERPROFILE%\.tauri` automatically. Running
   `npm run tauri build` directly fails with "no private key" unless the signing
   environment variables are set first.

3. Commit and push the code:

   ```powershell
   git add -A
   git commit -m "Release 0.1.2"
   git push origin main
   ```

4. Push the matching tag. This starts the release workflow:

   ```powershell
   git tag v0.1.2
   git push origin v0.1.2
   ```

GitHub Actions then builds `ClipCatch_0.1.2_x64-setup.exe`, the MSI, their `.sig`
files, and `latest.json`. When the build finishes, the release is published and
installed copies see an **Update available** button in the sidebar and in
**Settings → About**.

The tag must match the version in `tauri.conf.json`/`Cargo.toml`. Always use
`npm run bump` before tagging so the tag, app version, and `latest.json` agree.

## Signing key

The updater refuses unsigned artifacts. The repository secrets already contain:

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

Keep a safe offline backup of both. If the private key or password is lost, existing
installations can never receive another update. Do not change the public key in
`src-tauri/tauri.conf.json` unless you intentionally want to break the update chain.

The private key and password live outside the repository, in
`%USERPROFILE%\.tauri\clipcatch-updater.key` and
`%USERPROFILE%\.tauri\clipcatch-updater.password.txt` on the release machine. Never
commit either file.

To build a signed installer locally, run:

```powershell
npm run build:release
```

It loads both values from `%USERPROFILE%\.tauri` automatically and builds the full
NSIS + MSI set. You can also set the two environment variables manually before
running `npm run tauri build`. The browser-only `npm run build` does not need them.

## First updater-enabled install

Builds before the updater was added cannot update themselves. Install one release
built by this workflow manually (the `.exe` is recommended). From that version
onward, every newer GitHub Release appears as an in-app update.

## Notes

- Prefer the NSIS `.exe` for installation and updates. The workflow tells the updater
  to prefer the NSIS bundle.
- Do not delete the `latest.json`, `.sig`, `.exe`, or `.msi` assets from a published
  release; installed clients need them for updates.
- Never replace a published version. Ship a fix as a higher version so every installed
  copy can move forward.
- The workflow can also be started with **Run workflow** in the Actions tab. It builds
  the version currently in the repository; only do this if that version has not already
  been released.
