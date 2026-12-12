const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const fullTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

export function exactTimestamp(ms: number): string {
  const date = new Date(ms);
  return `${dateFormatter.format(date)}, ${fullTimeFormatter.format(date)}`;
}

export function cardTimestamp(ms: number): string {
  const date = new Date(ms);
  return `${shortDateFormatter.format(date)} • ${timeFormatter.format(date)}`;
}

export function relativeTime(ms: number): string {
  const now = Date.now();
  const diff = Math.max(0, now - ms);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < 45_000) return "Just now";
  if (diff < hour) {
    const mins = Math.floor(diff / minute);
    return `${mins} min ago`;
  }
  if (diff < day) {
    const hours = Math.floor(diff / hour);
    return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  }
  if (diff < 2 * day) return "Yesterday";
  if (diff < 7 * day) {
    const days = Math.floor(diff / day);
    return `${days} days ago`;
  }
  return shortDateFormatter.format(new Date(ms));
}

export function relativeTimeLong(ms: number): string {
  const rel = relativeTime(ms);
  return `${rel} · ${exactTimestamp(ms)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function compactCount(value: number): string {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}m`;
}

export function fileNamesFromJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((entry): entry is string => typeof entry === "string");
    }
  } catch {
    // A non-JSON file clip is shown as plain text.
  }
  return [];
}

export function basename(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts[parts.length - 1] || path;
}

export function parentFolder(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 2] : "";
}

/**
 * A calm, human-readable path for labels: the last few segments prefixed with
 * an ellipsis. Keep the full value in a `title` tooltip for discoverability.
 */
export function compactPath(path: string | null | undefined, segments = 2): string {
  if (!path) return "";
  const normalized = path.replace(/\//g, "\\");
  const parts = normalized.split("\\").filter(Boolean);
  if (parts.length <= segments + 1) return path;
  const tail = parts.slice(-segments).join("\\");
  if (normalized.startsWith("\\\\")) {
    return `\\\\${parts.slice(0, 2).join("\\")}\\…\\${tail}`;
  }
  return `…\\${tail}`;
}

export function appDisplayName(app: string | null | undefined): string {
  if (!app) return "Unknown source";
  const known: Record<string, string> = {
    "chrome.exe": "Chrome",
    "msedge.exe": "Edge",
    "firefox.exe": "Firefox",
    "brave.exe": "Brave",
    "code.exe": "VS Code",
    "cursor.exe": "Cursor",
    "devenv.exe": "Visual Studio",
    "notepad.exe": "Notepad",
    "explorer.exe": "Explorer",
    "windowsterminal.exe": "Terminal",
    "wt.exe": "Terminal",
    "powershell.exe": "PowerShell",
    "pwsh.exe": "PowerShell",
    "cmd.exe": "Command Prompt",
    "snippingtool.exe": "Snipping Tool",
    "snippingtoolapp.exe": "Snipping Tool",
    "slack.exe": "Slack",
    "discord.exe": "Discord",
    "figma.exe": "Figma",
    "outlook.exe": "Outlook",
    "winword.exe": "Word",
    "excel.exe": "Excel",
    "postman.exe": "Postman",
    "dbeaver.exe": "DBeaver",
    "obs64.exe": "OBS Studio",
    "spotify.exe": "Spotify",
  };
  const lower = app.toLowerCase();
  if (known[lower]) return known[lower];
  return app
    .replace(/\.exe$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function collectionLabel(collection: string): string {
  const labels: Record<string, string> = {
    all: "All clips",
    pinned: "Pinned",
    today: "Today",
    secrets: "Secrets",
    code: "Code",
    links: "Links",
    images: "Images",
    files: "Files",
  };
  return labels[collection] ?? "All clips";
}

export function titleSourceLabel(source: string): string {
  if (source === "ai") return "AI";
  if (source === "user") return "Edited";
  return "Local";
}

export function categoryLabel(category: string): string {
  const labels: Record<string, string> = {
    code: "Code",
    link: "Link",
    command: "Command",
    note: "Note",
    contact: "Contact",
    config: "Config",
    other: "Other",
  };
  return labels[category] ?? "Other";
}

export function secretTypeLabel(type: string | null): string {
  const labels: Record<string, string> = {
    gemini_api_key: "Gemini API key",
    groq_api_key: "Groq API key",
    openai_api_key: "OpenAI API key",
    github_token: "GitHub token",
    aws_access_key: "AWS access key",
    jwt: "JWT token",
    private_key: "Private key",
    database_uri: "Database connection URI",
    password: "Password",
    bearer_token: "Bearer token",
    stripe_key: "Stripe key",
    slack_token: "Slack token",
    npm_token: "npm token",
    google_oauth_token: "Google OAuth token",
  };
  if (!type) return "Secret";
  return labels[type] ?? type.replace(/_/g, " ");
}

export function parseShortcutParts(shortcut: string): string[] {
  return shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
}
