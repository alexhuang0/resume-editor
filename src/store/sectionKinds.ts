import type { SectionKind } from "./schema";

/** Section kinds in menu order, with their display names. */
export const SECTION_KINDS: { kind: SectionKind; label: string }[] = [
  { kind: "experience", label: "Experience" },
  { kind: "education", label: "Education" },
  { kind: "projects", label: "Projects" },
  { kind: "skills", label: "Skills" },
  { kind: "custom", label: "Custom" },
];
