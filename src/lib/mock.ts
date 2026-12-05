import type {
  AiModelInfo,
  AppSettings,
  BackupStats,
  ClipDetail,
  ClipItem,
  Collection,
  Facets,
  ListClipsParams,
  SettingsPatch,
} from "./types";

const now = Date.now();
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

function svgThumb(width: number, height: number, body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const dashboardThumb = svgThumb(
  720,
  450,
  `<rect width="720" height="450" fill="#0A0F15"/>
   <rect width="150" height="450" fill="#0C141C"/>
   <rect x="20" y="26" width="22" height="22" rx="6" fill="#14B8A6"/>
   <rect x="52" y="30" width="58" height="12" rx="6" fill="#29414C"/>
   <rect x="20" y="86" width="110" height="30" rx="8" fill="#11323A"/>
   <rect x="30" y="97" width="64" height="8" rx="4" fill="#2DD4BF"/>
   <g fill="#21333D">
     <rect x="30" y="140" width="72" height="8" rx="4"/>
     <rect x="30" y="170" width="58" height="8" rx="4"/>
     <rect x="30" y="200" width="84" height="8" rx="4"/>
     <rect x="30" y="230" width="52" height="8" rx="4"/>
   </g>
   <rect x="150" y="0" width="370" height="450" fill="#0E1720"/>
   <rect x="174" y="28" width="176" height="18" rx="9" fill="#33505B"/>
   <rect x="174" y="62" width="322" height="34" rx="9" fill="#101F29" stroke="#1E323E"/>
   <rect x="174" y="114" width="322" height="62" rx="10" fill="#12222C" stroke="#1E3A44"/>
   <rect x="174" y="186" width="322" height="62" rx="10" fill="#101C25" stroke="#1B2B37"/>
   <rect x="174" y="258" width="322" height="62" rx="10" fill="#101C25" stroke="#1B2B37"/>
   <rect x="174" y="330" width="322" height="62" rx="10" fill="#101C25" stroke="#1B2B37"/>
   <rect x="192" y="130" width="140" height="12" rx="6" fill="#D6EAE7"/>
   <rect x="192" y="150" width="220" height="8" rx="4" fill="#37505A"/>
   <rect x="520" y="0" width="200" height="450" fill="#0C141C"/>
   <rect x="540" y="28" width="120" height="12" rx="6" fill="#33505B"/>
   <rect x="540" y="60" width="160" height="160" rx="12" fill="#122630"/>
   <rect x="552" y="72" width="64" height="8" rx="4" fill="#2DD4BF"/>
   <rect x="552" y="90" width="132" height="6" rx="3" fill="#2A404A"/>
   <rect x="552" y="104" width="112" height="6" rx="3" fill="#2A404A"/>
   <rect x="540" y="242" width="160" height="40" rx="8" fill="#15323A"/>
   <rect x="540" y="294" width="160" height="40" rx="8" fill="#101F29" stroke="#1E323E"/>
   <circle cx="655" cy="392" r="8" fill="#F97316"/>`,
);

const paletteThumb = svgThumb(
  720,
  450,
  `<rect width="720" height="450" fill="#F0FDFA"/>
   <rect x="44" y="44" width="632" height="64" rx="14" fill="#FFFFFF" stroke="#CCFBF1"/>
   <rect x="68" y="66" width="130" height="20" rx="10" fill="#134E4A"/>
   <rect x="44" y="132" width="196" height="274" rx="16" fill="#0D9488"/>
   <rect x="68" y="158" width="92" height="12" rx="6" fill="#5EEAD4"/>
   <rect x="68" y="184" width="140" height="8" rx="4" fill="#99F6E4"/>
   <rect x="262" y="132" width="196" height="274" rx="16" fill="#14B8A6"/>
   <rect x="286" y="158" width="92" height="12" rx="6" fill="#134E4A"/>
   <rect x="480" y="132" width="196" height="274" rx="16" fill="#EA580C"/>
   <rect x="504" y="158" width="92" height="12" rx="6" fill="#FFF7ED"/>
   <rect x="504" y="184" width="140" height="8" rx="4" fill="#FED7AA"/>`,
);

function makeClip(
  partial: Pick<
    ClipDetail,
    | "id"
    | "contentType"
    | "title"
    | "titleSource"
    | "category"
    | "isSecret"
    | "sourceApp"
    | "sourceWindow"
    | "lastCopiedAt"
  > &
    Partial<ClipDetail>,
): ClipDetail {
  const text = partial.textContent ?? null;
  return {
    id: partial.id,
    contentType: partial.contentType,
    title: partial.title,
    titleSource: partial.titleSource,
    category: partial.category,
    isSecret: partial.isSecret,
    secretType: partial.secretType ?? null,
    sourceApp: partial.sourceApp,
    sourceWindow: partial.sourceWindow,
    sourceUrl: partial.sourceUrl ?? null,
    isPinned: partial.isPinned ?? false,
    copyCount: partial.copyCount ?? 1,
    charCount: partial.charCount ?? text?.length ?? 0,
    preview: partial.preview ?? (text ?? "").slice(0, 260),
    thumbDataUrl: partial.thumbDataUrl ?? null,
    hasMedia: Boolean(partial.mediaDataUrl),
    tags: partial.tags ?? [],
    createdAt: partial.createdAt ?? partial.lastCopiedAt,
    lastCopiedAt: partial.lastCopiedAt,
    textContent: text,
    htmlContent: partial.htmlContent ?? null,
    mediaPath: partial.mediaPath ?? null,
    mediaDataUrl: partial.mediaDataUrl ?? null,
  };
}

let clips: ClipDetail[] = [
  makeClip({
    id: 1,
    contentType: "text",
    title: "Gemini API Key — Google AI Studio",
    titleSource: "local",
    category: "other",
    isSecret: true,
    secretType: "gemini_api_key",
    sourceApp: "chrome.exe",
    sourceWindow: "Google AI Studio - Google Chrome",
    sourceUrl: "https://aistudio.google.com/apikey",
    textContent: "AIzaSyD4kQ9mN2vX7pL5rT8wY3cH6jF1sB0gZ9xQ",
    preview: "AIzaSyD4kQ9mN2vX7pL5rT8wY3cH6jF1sB0gZ9xQ",
    tags: ["api", "gemini"],
    isPinned: true,
    copyCount: 4,
    lastCopiedAt: now - 4 * minute,
    createdAt: now - 3 * day,
  }),
  makeClip({
    id: 2,
    contentType: "text",
    title: "Retry backoff helper",
    titleSource: "ai",
    category: "code",
    isSecret: false,
    sourceApp: "code.exe",
    sourceWindow: "retry.rs — clipvault — Visual Studio Code",
    textContent:
      "fn backoff(attempt: u32) -> Duration {\n    let base = 250u64;\n    Duration::from_millis(base * 2u64.pow(attempt.min(5)))\n}",
    tags: ["rust", "retry", "backend"],
    copyCount: 2,
    lastCopiedAt: now - 11 * minute,
    createdAt: now - 2 * day,
  }),
  makeClip({
    id: 3,
    contentType: "html",
    title: "Stripe Payment Intents API",
    titleSource: "ai",
    category: "link",
    isSecret: false,
    sourceApp: "chrome.exe",
    sourceWindow: "Payment Intents | Stripe API Reference - Google Chrome",
    sourceUrl: "https://docs.stripe.com/api/payment_intents/create",
    textContent:
      "Create a PaymentIntent\n\nCreates a PaymentIntent object. After the PaymentIntent is created, attach a payment method and confirm to continue the payment.",
    htmlContent:
      "<h2>Create a PaymentIntent</h2><p>Creates a PaymentIntent object. After the PaymentIntent is created, attach a payment method and confirm to continue the payment.</p>",
    tags: ["payments", "api"],
    lastCopiedAt: now - 26 * minute,
    createdAt: now - 26 * minute,
  }),
  makeClip({
    id: 4,
    contentType: "image",
    title: "Dashboard layout screenshot",
    titleSource: "local",
    category: "other",
    isSecret: false,
    sourceApp: "snippingtool.exe",
    sourceWindow: "Snipping Tool",
    preview: "",
    thumbDataUrl: dashboardThumb,
    mediaDataUrl: dashboardThumb,
    mediaPath: "media/images/preview-dashboard.png",
    tags: ["design", "clipvault"],
    isPinned: true,
    copyCount: 3,
    lastCopiedAt: now - 52 * minute,
    createdAt: now - 52 * minute,
  }),
  makeClip({
    id: 5,
    contentType: "text",
    title: "Email: maya@northwind.studio",
    titleSource: "local",
    category: "contact",
    isSecret: false,
    sourceApp: "outlook.exe",
    sourceWindow: "Re: Q1 launch — Outlook",
    textContent: "maya@northwind.studio",
    tags: ["client"],
    lastCopiedAt: now - 1 * hour,
    createdAt: now - 1 * hour,
  }),
  makeClip({
    id: 6,
    contentType: "text",
    title: "Database Connection URI — PowerShell",
    titleSource: "local",
    category: "other",
    isSecret: true,
    secretType: "database_uri",
    sourceApp: "pwsh.exe",
    sourceWindow: "PowerShell 7",
    textContent: "postgres://clipvault:staging-pass@db.internal:5432/clipvault",
    preview: "postgres://clipvault:staging-pass@db.internal:5432/clipvault",
    tags: ["database", "staging"],
    copyCount: 2,
    lastCopiedAt: now - 2 * hour,
    createdAt: now - 5 * day,
  }),
  makeClip({
    id: 7,
    contentType: "text",
    title: "Calm launch page principle",
    titleSource: "ai",
    category: "note",
    isSecret: false,
    sourceApp: "chrome.exe",
    sourceWindow: "Launch notes — Notion - Google Chrome",
    textContent:
      "The launch page should feel calm: one clear promise, generous whitespace, and a single action. Everything else can wait until the second screen.",
    tags: ["copy", "launch"],
    copyCount: 5,
    lastCopiedAt: now - 4 * hour,
    createdAt: now - 9 * day,
  }),
  makeClip({
    id: 8,
    contentType: "text",
    title: "Daily clip volume query",
    titleSource: "ai",
    category: "code",
    isSecret: false,
    sourceApp: "dbeaver.exe",
    sourceWindow: "SQL editor — clipvault — DBeaver",
    textContent:
      "SELECT date_trunc('day', created_at) AS day,\n       COUNT(*) FILTER (WHERE is_secret = 0) AS clips,\n       COUNT(*) FILTER (WHERE is_secret = 1) AS secrets\nFROM clips\nWHERE created_at >= now() - interval '30 days'\nGROUP BY day\nORDER BY day DESC;",
    tags: ["sql", "analytics"],
    lastCopiedAt: now - 6 * hour,
    createdAt: now - 4 * day,
  }),
  makeClip({
    id: 9,
    contentType: "files",
    title: "3 project files — Explorer",
    titleSource: "local",
    category: "other",
    isSecret: false,
    sourceApp: "explorer.exe",
    sourceWindow: "ClipCatch",
    textContent: JSON.stringify([
      "S:\\ClipCatch\\clipvault_prd.md",
      "S:\\ClipCatch\\design-system\\clipvault\\MASTER.md",
      "S:\\ClipCatch\\package.json",
    ]),
    preview:
      "clipvault_prd.md  ·  MASTER.md  ·  package.json",
    tags: ["clipvault", "project"],
    isPinned: true,
    lastCopiedAt: now - 8 * hour,
    createdAt: now - 8 * hour,
  }),
  makeClip({
    id: 10,
    contentType: "text",
    title: "App window configuration",
    titleSource: "ai",
    category: "config",
    isSecret: false,
    sourceApp: "code.exe",
    sourceWindow: "tauri.conf.json — ClipCatch — Visual Studio Code",
    textContent:
      '{\n  "productName": "ClipVault",\n  "windows": ["main", "overlay"],\n  "storage": "S:\\\\ClipCatch\\\\data"\n}',
    tags: ["tauri", "config"],
    lastCopiedAt: now - 1 * day,
    createdAt: now - 1 * day,
  }),
  makeClip({
    id: 11,
    contentType: "text",
    title: "GitHub Token — GitHub",
    titleSource: "local",
    category: "other",
    isSecret: true,
    secretType: "github_token",
    sourceApp: "chrome.exe",
    sourceWindow: "Personal access tokens — GitHub - Google Chrome",
    textContent: "ghp_4rT7yH2nJ8kL5pQ9wX3cV6bN1mA0sD7fG2hK",
    preview: "ghp_4rT7yH2nJ8kL5pQ9wX3cV6bN1mA0sD7fG2hK",
    tags: ["github", "token"],
    copyCount: 3,
    lastCopiedAt: now - 1 * day - 2 * hour,
    createdAt: now - 14 * day,
  }),
  makeClip({
    id: 12,
    contentType: "text",
    title: "Cargo release build",
    titleSource: "ai",
    category: "command",
    isSecret: false,
    sourceApp: "pwsh.exe",
    sourceWindow: "PowerShell 7",
    textContent: "cargo build --release --target x86_64-pc-windows-msvc",
    tags: ["rust", "build"],
    lastCopiedAt: now - 1 * day - 5 * hour,
    createdAt: now - 7 * day,
  }),
  makeClip({
    id: 13,
    contentType: "text",
    title: "Clip item interface",
    titleSource: "ai",
    category: "code",
    isSecret: false,
    sourceApp: "cursor.exe",
    sourceWindow: "types.ts — ClipVault — Cursor",
    textContent:
      'interface ClipItem {\n  id: number;\n  title: string;\n  titleSource: "local" | "ai" | "user";\n  isSecret: boolean;\n  tags: string[];\n}',
    tags: ["typescript", "types"],
    lastCopiedAt: now - 2 * day,
    createdAt: now - 11 * day,
  }),
  makeClip({
    id: 14,
    contentType: "text",
    title: "Color Hex (#0D9488)",
    titleSource: "local",
    category: "note",
    isSecret: false,
    sourceApp: "figma.exe",
    sourceWindow: "ClipVault — Colors — Figma",
    textContent: "#0D9488",
    tags: ["figma", "color"],
    lastCopiedAt: now - 2 * day - 3 * hour,
    createdAt: now - 2 * day - 3 * hour,
  }),
  makeClip({
    id: 15,
    contentType: "text",
    title: "JWT Token — Postman",
    titleSource: "local",
    category: "other",
    isSecret: true,
    secretType: "jwt",
    sourceApp: "postman.exe",
    sourceWindow: "ClipVault API — Postman",
    textContent:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkNsaXB WYXV0aCJ9.4f7a2b9c1d8e",
    preview:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkNsaXBWYXVsdCJ9.4f7a2b9c1d8e",
    tags: ["auth"],
    copyCount: 2,
    lastCopiedAt: now - 3 * day,
    createdAt: now - 16 * day,
  }),
  makeClip({
    id: 16,
    contentType: "text",
    title: "Calm technology principles",
    titleSource: "ai",
    category: "link",
    isSecret: false,
    sourceApp: "msedge.exe",
    sourceWindow: "Calm Technology — Principles — Microsoft Edge",
    sourceUrl: "https://calmtech.com/",
    textContent:
      "Calm technology engages both the center and the periphery of our attention, and in fact moves back and forth between the two.",
    tags: ["ux", "reading"],
    lastCopiedAt: now - 3 * day - 2 * hour,
    createdAt: now - 3 * day - 2 * hour,
  }),
  makeClip({
    id: 17,
    contentType: "text",
    title: "Reset staging before demo",
    titleSource: "user",
    category: "note",
    isSecret: false,
    sourceApp: "slack.exe",
    sourceWindow: "ClipVault team — Slack",
    textContent:
      "Reset the staging database before Thursday's demo. The seed script lives in scripts/seed.sql.",
    tags: ["ops", "demo"],
    copyCount: 2,
    lastCopiedAt: now - 4 * day,
    createdAt: now - 4 * day,
  }),
  makeClip({
    id: 18,
    contentType: "image",
    title: "Brand palette exploration",
    titleSource: "user",
    category: "other",
    isSecret: false,
    sourceApp: "figma.exe",
    sourceWindow: "ClipVault — Palette — Figma",
    preview: "",
    thumbDataUrl: paletteThumb,
    mediaDataUrl: paletteThumb,
    mediaPath: "media/images/preview-palette.png",
    tags: ["design", "figma"],
    lastCopiedAt: now - 5 * day,
    createdAt: now - 5 * day,
  }),
  makeClip({
    id: 19,
    contentType: "text",
    title: "Overlay keyboard pass first",
    titleSource: "ai",
    category: "note",
    isSecret: false,
    sourceApp: "slack.exe",
    sourceWindow: "#product — ClipVault — Slack",
    textContent:
      "Ship the overlay keyboard pass first — arrows, enter, escape. Polish the inspector after that.",
    tags: ["product", "overlay"],
    copyCount: 2,
    lastCopiedAt: now - 6 * day,
    createdAt: now - 6 * day,
  }),
  makeClip({
    id: 20,
    contentType: "text",
    title: "Chunk list helper",
    titleSource: "ai",
    category: "code",
    isSecret: false,
    sourceApp: "code.exe",
    sourceWindow: "helpers.py — analytics — Visual Studio Code",
    textContent:
      "def chunked(items, size=50):\n    for start in range(0, len(items), size):\n        yield items[start:start + size]",
    tags: ["python", "utils"],
    lastCopiedAt: now - 8 * day,
    createdAt: now - 8 * day,
  }),
];

const defaultModels: AiModelInfo[] = [
  {
    id: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    description: "Fastest low-cost model for short clipboard titles.",
  },
  {
    id: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    description: "Fallback model with broad availability.",
  },
  {
    id: "gemini-3.1-pro",
    displayName: "Gemini 3.1 Pro",
    description: "Higher quality reasoning for complex snippets.",
  },
  {
    id: "gemini-3.5-flash",
    displayName: "Gemini 3.5 Flash",
    description: "Balanced speed and quality.",
  },
];

let settings: AppSettings = {
  storageRoot: "C:\\Users\\you\\AppData\\Local\\ClipVault\\data",
  onboardingComplete: true,
  autostart: true,
  startMinimized: false,
  overlayShortcut: "Alt+V",
  aiEnabled: true,
  aiProvider: "gemini",
  aiModel: "gemini-3.5-flash-lite",
  aiFallbackModel: "gemini-3.1-flash-lite",
  secretCloudPolicy: "block",
  respectPasswordManagers: true,
  excludedApps: [
    "KeePassXC.exe",
    "1Password.exe",
    "Bitwarden.exe",
    "Keeper.exe",
    "Dashlane.exe",
    "RoboForm.exe",
  ],
  retentionDays: null,
  theme: "dark",
  capturePaused: false,
  hasAiKey: true,
  aiModels: defaultModels,
  version: "0.1.0",
  dbPath: "C:\\Users\\you\\AppData\\Local\\ClipVault\\data\\clipvault.db",
  configPath: "C:\\Users\\you\\AppData\\Local\\ClipVault\\config.json",
};

function toItem(clip: ClipDetail): ClipItem {
  const item = { ...clip };
  delete (item as Partial<ClipDetail>).textContent;
  delete (item as Partial<ClipDetail>).htmlContent;
  delete (item as Partial<ClipDetail>).mediaPath;
  delete (item as Partial<ClipDetail>).mediaDataUrl;
  return item;
}

function delay<T>(value: T, ms = 90): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function todayStart(): number {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function matchesCollection(clip: ClipDetail, collection: Collection | null): boolean {
  switch (collection) {
    case "pinned":
      return clip.isPinned;
    case "today":
      return clip.lastCopiedAt >= todayStart();
    case "secrets":
      return clip.isSecret;
    case "code":
      return clip.category === "code";
    case "links":
      return clip.category === "link";
    case "images":
      return clip.contentType === "image";
    case "files":
      return clip.contentType === "files";
    default:
      return true;
  }
}

function matchesQuery(clip: ClipDetail, query: string): boolean {
  if (!query.trim()) return true;
  const haystack = [
    clip.title,
    clip.preview,
    clip.textContent ?? "",
    clip.sourceApp ?? "",
    clip.sourceWindow ?? "",
    clip.sourceUrl ?? "",
    clip.tags.join(" "),
  ]
    .join("\n")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export async function listClips(params: ListClipsParams = {}): Promise<ClipItem[]> {
  const filtered = clips
    .filter((clip) => matchesCollection(clip, params.collection ?? null))
    .filter((clip) => matchesQuery(clip, params.query ?? ""))
    .filter((clip) =>
      params.sourceApp ? clip.sourceApp === params.sourceApp : true,
    )
    .filter((clip) =>
      params.tag
        ? clip.tags.some((tag) => tag.toLowerCase() === params.tag?.toLowerCase())
        : true,
    )
    .filter((clip) => (params.pinnedOnly ? clip.isPinned : true))
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.lastCopiedAt - a.lastCopiedAt;
    });
  const offset = params.offset ?? 0;
  const limit = params.limit ?? 120;
  return delay(filtered.slice(offset, offset + limit).map(toItem));
}

export async function getClip(id: number): Promise<ClipDetail> {
  const clip = clips.find((entry) => entry.id === id);
  if (!clip) throw new Error("That clip no longer exists.");
  return delay({ ...clip }, 60);
}

export async function getFacets(): Promise<Facets> {
  const sourceCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  for (const clip of clips) {
    if (clip.sourceApp) {
      sourceCounts.set(clip.sourceApp, (sourceCounts.get(clip.sourceApp) ?? 0) + 1);
    }
    for (const tag of clip.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  return delay({
    total: clips.length,
    pinned: clips.filter((clip) => clip.isPinned).length,
    secrets: clips.filter((clip) => clip.isSecret).length,
    today: clips.filter((clip) => clip.lastCopiedAt >= todayStart()).length,
    images: clips.filter((clip) => clip.contentType === "image").length,
    code: clips.filter((clip) => clip.category === "code").length,
    links: clips.filter((clip) => clip.category === "link").length,
    sourceApps: [...sourceCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    tags: [...tagCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  });
}

export async function getSettings(): Promise<AppSettings> {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const theme = params.get("theme");
    if (theme === "light" || theme === "dark" || theme === "system") {
      settings = { ...settings, theme };
    }
    if (params.get("onboarding") === "1") {
      return delay({
        ...settings,
        onboardingComplete: false,
        aiModels: [...settings.aiModels],
      });
    }
  }
  return delay({ ...settings, aiModels: [...settings.aiModels] });
}

export async function completeOnboarding(
  storageRoot: string | null,
): Promise<AppSettings> {
  const root = storageRoot?.trim();
  settings = {
    ...settings,
    storageRoot: root ? root : settings.storageRoot,
    onboardingComplete: true,
  };
  return delay({ ...settings, aiModels: [...settings.aiModels] }, 180);
}

export async function saveSettings(patch: SettingsPatch): Promise<AppSettings> {
  settings = { ...settings, ...patch };
  return delay({ ...settings, aiModels: [...settings.aiModels] }, 160);
}

export async function saveAiApiKey(key: string): Promise<AppSettings> {
  if (key.trim().length < 20) throw new Error("Paste a valid Gemini API key.");
  settings = {
    ...settings,
    hasAiKey: true,
    aiProvider: "gemini",
    aiModels: defaultModels,
  };
  return delay({ ...settings, aiModels: [...settings.aiModels] }, 420);
}

export async function deleteAiApiKey(): Promise<AppSettings> {
  settings = { ...settings, hasAiKey: false, aiModels: [] };
  return delay({ ...settings, aiModels: [] }, 120);
}

export async function fetchAiModels(): Promise<AiModelInfo[]> {
  return delay(defaultModels, 360);
}

export async function regenerateTitle(id: number): Promise<ClipItem> {
  const clip = clips.find((entry) => entry.id === id);
  if (!clip) throw new Error("That clip no longer exists.");
  if (clip.isSecret && settings.secretCloudPolicy === "block") {
    throw new Error(
      "Secret Firewall: this clip contains a credential and will not be sent to Gemini.",
    );
  }
  const improved: Record<number, string> = {
    7: "Calm launch page principle",
    13: "Clip item TypeScript interface",
    20: "Python list chunk helper",
  };
  clip.title = improved[id] ?? clip.title.replace(/ — .*$/, "");
  clip.titleSource = "ai";
  return delay(toItem(clip), 650);
}

export async function updateClip(payload: {
  id: number;
  title?: string | null;
  tags?: string[] | null;
  pinned?: boolean | null;
}): Promise<ClipItem> {
  const clip = clips.find((entry) => entry.id === payload.id);
  if (!clip) throw new Error("That clip no longer exists.");
  if (payload.title != null && payload.title.trim()) {
    clip.title = payload.title.trim();
    clip.titleSource = "user";
  }
  if (payload.tags != null) clip.tags = payload.tags;
  if (payload.pinned != null) clip.isPinned = payload.pinned;
  return delay(toItem(clip), 70);
}

export async function deleteClip(id: number): Promise<boolean> {
  const before = clips.length;
  clips = clips.filter((clip) => clip.id !== id);
  return delay(clips.length !== before, 70);
}

export async function clearUnpinned(): Promise<number> {
  const before = clips.length;
  clips = clips.filter((clip) => clip.isPinned);
  return delay(before - clips.length, 120);
}

export async function clearAll(): Promise<number> {
  const before = clips.length;
  clips = [];
  return delay(before, 120);
}

export async function setCapturePaused(paused: boolean): Promise<boolean> {
  settings = { ...settings, capturePaused: paused };
  return delay(paused, 60);
}

export async function copyClip(id: number): Promise<void> {
  const clip = clips.find((entry) => entry.id === id);
  if (!clip) throw new Error("That clip no longer exists.");
  clip.copyCount += 1;
  clip.lastCopiedAt = Date.now();
  if (clip.textContent && !clip.isSecret) {
    try {
      await navigator.clipboard.writeText(clip.textContent);
    } catch {
      // Browser previews can block clipboard writes; the interaction still works.
    }
  }
  return delay(undefined, 40);
}

export async function pasteClip(id: number): Promise<void> {
  await copyClip(id);
  return delay(undefined, 30);
}

export async function exportBackup(path: string): Promise<BackupStats> {
  const blob = new Blob([JSON.stringify({ format: "clipvault-backup", clips }, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = path || "ClipVault-backup-demo.json";
  anchor.click();
  URL.revokeObjectURL(url);
  return delay({
    clips: clips.length,
    mediaFiles: clips.filter((clip) => clip.hasMedia).length,
    bytes: blob.size,
    path: anchor.download,
  });
}

export async function importBackup(path: string): Promise<BackupStats> {
  return delay({
    clips: 0,
    mediaFiles: 0,
    bytes: 0,
    path,
  });
}
