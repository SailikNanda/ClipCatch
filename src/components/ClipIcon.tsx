import {
  Code2,
  FileText,
  FolderOpen,
  Image,
  KeyRound,
  Link2,
  Mail,
  Settings2,
  StickyNote,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import type { ClipItem } from "../lib/types";

type IconSpec = { icon: LucideIcon; tone: string };

export function clipIconSpec(
  clip: Pick<ClipItem, "category" | "contentType" | "isSecret">,
): IconSpec {
  if (clip.isSecret) return { icon: KeyRound, tone: "text-danger bg-danger-soft" };
  if (clip.contentType === "image") return { icon: Image, tone: "text-muted bg-panel-3" };
  if (clip.contentType === "files") return { icon: FolderOpen, tone: "text-muted bg-panel-3" };
  switch (clip.category) {
    case "code":
      return { icon: Code2, tone: "text-muted bg-panel-3" };
    case "link":
      return { icon: Link2, tone: "text-muted bg-panel-3" };
    case "command":
      return { icon: Terminal, tone: "text-muted bg-panel-3" };
    case "note":
      return { icon: StickyNote, tone: "text-muted bg-panel-3" };
    case "contact":
      return { icon: Mail, tone: "text-muted bg-panel-3" };
    case "config":
      return { icon: Settings2, tone: "text-muted bg-panel-3" };
    default:
      return { icon: FileText, tone: "text-muted bg-panel-3" };
  }
}

export function ClipIcon({
  clip,
  size = 36,
  className = "",
}: {
  clip: Pick<ClipItem, "category" | "contentType" | "isSecret">;
  size?: number;
  className?: string;
}) {
  const { icon: Icon, tone } = clipIconSpec(clip);
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-md border border-line ${tone} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.46)} strokeWidth={1.8} />
    </span>
  );
}
