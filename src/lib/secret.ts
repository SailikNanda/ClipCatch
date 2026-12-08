const PREFIXES: Record<string, string> = {
  gemini_api_key: "AIzaSy",
  groq_api_key: "gsk_",
  openai_api_key: "sk-",
  github_token: "ghp_",
  aws_access_key: "AKIA",
  jwt: "eyJ",
  database_uri: "postgres://",
  private_key: "-----BEGIN PRIVATE KEY-----",
  bearer_token: "Bearer ",
  stripe_key: "sk_",
  slack_token: "xox",
  npm_token: "npm_",
  google_oauth_token: "ya29.",
};

/** Masks a credential while keeping a short, recognisable prefix and suffix. */
export function maskSecret(value: string | null | undefined, secretType?: string | null): string {
  if (!value) return "••••••••••••";
  const trimmed = value.trim();
  if (!trimmed) return "••••••••••••";

  if (trimmed.includes("\n") || trimmed.includes("PRIVATE KEY")) {
    const firstLine = trimmed.split(/\r?\n/)[0] ?? "";
    const isPemHeader = /^-----BEGIN [A-Z ]*PRIVATE KEY-----$/.test(firstLine.trim());
    const noPrefix = secretType === "password" || secretType === "bearer_token";
    // Only a short, well-formed PEM marker may be shown. An escaped single-line
    // private key must not leak through as its own "header".
    const header = isPemHeader
      ? firstLine.trim()
      : noPrefix
        ? ""
        : (PREFIXES[secretType ?? ""] ?? "");
    return `${header} … ••••••••••••••••`.trimStart();
  }

  // Never reveal the first characters of a password or bearer token. Provider
  // keys have a recognisable public prefix; passwords do not.
  const safeType = secretType ?? "";
  const knownPrefix = PREFIXES[safeType] ?? "";
  const prefix =
    safeType === "password" || safeType === "bearer_token" ? "" : knownPrefix;
  const tail =
    safeType === "password" || safeType === "bearer_token" || !knownPrefix
      ? ""
      : trimmed.length > prefix.length + 8
        ? trimmed.slice(-4)
        : "";
  const bullets = "•".repeat(
    Math.max(8, Math.min(22, trimmed.length - prefix.length - tail.length)),
  );
  return `${prefix}${bullets}${tail}`;
}

export function concealPreview(preview: string, title: string): string {
  if (title.toLowerCase().includes("private key")) {
    return "••••••••••••••••••••";
  }
  if (!preview) return "Secret content is hidden";
  return "•".repeat(Math.min(56, Math.max(12, preview.length)));
}

export function isSecretType(type: string | null): boolean {
  return Boolean(type && type.length > 0);
}
