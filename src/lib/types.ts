export type ContentType = "text" | "html" | "image" | "files";
export type TitleSource = "local" | "ai" | "user";
export type Category =
  | "code"
  | "link"
  | "command"
  | "note"
  | "contact"
  | "config"
  | "other";

export type Collection =
  | "all"
  | "pinned"
  | "today"
  | "secrets"
  | "code"
  | "links"
  | "images"
  | "files";

export interface ClipItem {
  id: number;
  contentType: ContentType;
  title: string;
  titleSource: TitleSource;
  category: Category;
  isSecret: boolean;
  secretType: string | null;
  sourceApp: string | null;
  sourceWindow: string | null;
  sourceUrl: string | null;
  isPinned: boolean;
  copyCount: number;
  charCount: number;
  preview: string;
  thumbDataUrl: string | null;
  hasMedia: boolean;
  tags: string[];
  createdAt: number;
  lastCopiedAt: number;
}

export interface ClipDetail extends ClipItem {
  textContent: string | null;
  htmlContent: string | null;
  mediaPath: string | null;
  mediaDataUrl: string | null;
}

export interface FacetCount {
  name: string;
  count: number;
}

export interface Facets {
  total: number;
  pinned: number;
  secrets: number;
  today: number;
  images: number;
  code: number;
  links: number;
  sourceApps: FacetCount[];
  tags: FacetCount[];
}

export interface AiModelInfo {
  id: string;
  displayName: string;
  description: string | null;
}

export interface AppSettings {
  storageRoot: string;
  onboardingComplete: boolean;
  autostart: boolean;
  startMinimized: boolean;
  overlayShortcut: string;
  aiEnabled: boolean;
  aiProvider: string;
  aiModel: string;
  aiFallbackModel: string;
  secretCloudPolicy: "block" | "metadata_only" | string;
  respectPasswordManagers: boolean;
  excludedApps: string[];
  retentionDays: number | null;
  theme: "dark" | "light" | "system" | string;
  capturePaused: boolean;
  hasAiKey: boolean;
  aiModels: AiModelInfo[];
  version: string;
  dbPath: string;
  configPath: string;
}

export interface SettingsPatch {
  storageRoot?: string;
  autostart?: boolean;
  startMinimized?: boolean;
  overlayShortcut?: string;
  aiEnabled?: boolean;
  aiModel?: string;
  aiFallbackModel?: string;
  secretCloudPolicy?: string;
  respectPasswordManagers?: boolean;
  excludedApps?: string[];
  retentionDays?: number;
  theme?: string;
}

export interface BackupStats {
  clips: number;
  mediaFiles: number;
  bytes: number;
  path: string;
}

export interface ListClipsParams {
  query?: string | null;
  collection?: Collection | null;
  sourceApp?: string | null;
  tag?: string | null;
  pinnedOnly?: boolean;
  limit?: number;
  offset?: number;
}
