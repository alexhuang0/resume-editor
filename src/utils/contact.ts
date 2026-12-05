/**
 * A contact field is a phone number when its link is `tel:` or its label is
 * mostly digits (at least 7, allowing `+ ( ) - .` and spaces).
 */
export function isPhoneField(label: string, url?: string): boolean {
  if (url?.trim().toLowerCase().startsWith("tel:")) return true;
  const t = label.trim();
  return /^\+?[\d\s().-]+$/.test(t) && (t.match(/\d/g)?.length ?? 0) >= 7;
}
