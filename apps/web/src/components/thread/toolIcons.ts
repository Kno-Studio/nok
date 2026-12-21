import type { Tint } from "@nok/ui/components/tint";
import {
  Bot,
  FileText,
  Globe,
  ListChecks,
  Pencil,
  Search,
  SquareTerminal,
  Wrench,
} from "lucide-react";
import type { ToolKind } from "@/lib/tool-summary";

export const toolIcons: Record<ToolKind, typeof FileText> = {
  read: FileText,
  edit: Pencil,
  run: SquareTerminal,
  search: Search,
  web: Globe,
  agent: Bot,
  plan: ListChecks,
  other: Wrench,
};

export const toolTints: Partial<Record<ToolKind, Tint>> = {
  read: "look",
  search: "look",
  web: "look",
  edit: "edit",
  run: "run",
};
