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
  if (clip.isSecret) return { icon: KeyRound, tone: "text-rose-500 bg-rose-500/10" };
  if (clip.contentType === "image")
    return { icon: Image, tone: "text-violet-500 bg-violet-500/10" };
  if (clip.contentType === "files")
    return { icon: FolderOpen, tone: "text-amber-500 bg-amber-500/10" };
  switch (clip.category) {
    case "code":
      return { icon: Code2, tone: "text-sky-500 bg-sky-500/10" };
    case "link":
      return { icon: Link2, tone: "text-cyan-600 bg-cyan-500/10" };
    case "command":
      return { icon: Terminal, tone: "text-emerald-500 bg-emerald-500/10" };
    case "note":
      return { icon: StickyNote, tone: "text-amber-500 bg-amber-500/10" };
    case "contact":
      return { icon: Mail, tone: "text-violet-500 bg-violet-500/10" };
    case "config":
      return { icon: Settings2, tone: "text-slate-400 bg-slate-500/10" };
    default:
      return { icon: FileText, tone: "text-slate-400 bg-slate-500/10" };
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
      className={`grid shrink-0 place-items-center rounded-[9px] ${tone} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.47)} strokeWidth={1.9} />
    </span>
  );
}
