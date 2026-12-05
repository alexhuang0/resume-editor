/**
 * Which icon a link gets. Pure, so the preview, the editor and the Markdown
 * export all agree. Rendering lives in `components/BrandIcons.tsx`.
 */

export type IconName = "link" | "github" | "linkedin";

/**
 * The brand a URL belongs to, decided by its HOST and never by its text, so a
 * bullet that merely mentions "GitHub" is unaffected. `www.` and subdomains
 * count; look-alikes such as `notgithub.com` do not. Schemes without a host
 * (`mailto:`, `tel:`) and anything unparseable give `null`. A scheme-less
 * `github.com/jake` is accepted, since that is how people type it.
 */
export function brandForUrl(url?: string): "github" | "linkedin" | null {
  const raw = url?.trim();
  if (!raw) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (is("github.com")) return "github";
  if (is("linkedin.com")) return "linkedin";
  return null;
}

/**
 * Reserved link text that turns a Markdown link into an icon-only link:
 * `[:link:](url)`. The label doubles as the accessible name and as the plain
 * text used by the Markdown export.
 */
const ICON_TOKENS: Record<string, { icon: IconName; label: string }> = {
  link: { icon: "link", label: "Link" },
  github: { icon: "github", label: "GitHub" },
  linkedin: { icon: "linkedin", label: "LinkedIn" },
};

/** The icon for link text like `:github:`, or `null` when it is ordinary text. */
export function iconToken(linkText: string): { icon: IconName; label: string } | null {
  const m = /^:([a-z]+):$/.exec(linkText.trim());
  return m ? (ICON_TOKENS[m[1]] ?? null) : null;
}

/**
 * Rewrites icon-only links as readable ones (`[:github:](u)` becomes
 * `[GitHub](u)`) for exports where there is no icon to draw. A backslash before
 * the bracket keeps it literal, matching the inline parser.
 */
export function iconLinksToText(markdown: string): string {
  return markdown.replace(/(\\*)\[:([a-z]+):\]\(/g, (whole, slashes: string, name: string) => {
    const token = ICON_TOKENS[name];
    if (!token || slashes.length % 2 === 1) return whole;
    return `${slashes}[${token.label}](`;
  });
}
