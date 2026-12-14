import {
  Boxes,
  BriefcaseBusiness,
  Code2,
  FileText,
  GraduationCap,
  Image,
  ShieldCheck,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { ToolCategoryId } from "@alp0/tool-core";

export const CATEGORY_VISUALS: Record<ToolCategoryId, { icon: LucideIcon }> = {
  developer: { icon: Code2 },
  text: { icon: FileText },
  media: { icon: Image },
  productivity: { icon: BriefcaseBusiness },
  utility: { icon: Wrench },
  security: { icon: ShieldCheck },
  education: { icon: GraduationCap },
  lifestyle: { icon: Sparkles },
  other: { icon: Boxes },
};
