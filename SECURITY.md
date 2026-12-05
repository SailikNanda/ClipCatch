# Security Policy

ClipVault keeps clipboard history on your PC. The only outbound requests are optional
Gemini API calls for model discovery and non-secret titling. API keys live in Windows
Credential Manager.

## Supported versions

Only the newest release receives security fixes. If you build from source, test against
the latest `main`.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Include the ClipVault version, Windows version, reproduction steps and impact.

Do not open a public issue for an unfixed vulnerability. You will get an acknowledgement
as soon as possible, and credit in the release notes if you want it.

## Scope

Useful reports include:

- Secret Firewall bypasses that send a credential to Gemini.
- Backup path traversal, ZIP bombs, or unencrypted exports.
- Clipboard memory-safety issues or cross-application HTML injection.
- Tauri capability or CSP weaknesses.
- API-key disclosure or insecure storage.

The Secret Firewall is a best-effort local filter, not a guarantee. A local attacker who
can already read your Windows profile, or someone with physical access to an unlocked PC
without disk encryption, is outside the threat model.
