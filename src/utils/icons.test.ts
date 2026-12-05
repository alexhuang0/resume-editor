import { describe, expect, it } from "vitest";
import { brandForUrl, iconLinksToText, iconToken } from "./icons";

describe("brandForUrl", () => {
  it("recognises GitHub and LinkedIn by host", () => {
    expect(brandForUrl("https://github.com/jake")).toBe("github");
    expect(brandForUrl("https://www.github.com/jake/repo")).toBe("github");
    expect(brandForUrl("https://gist.github.com/jake")).toBe("github");
    expect(brandForUrl("https://linkedin.com/in/jake")).toBe("linkedin");
    expect(brandForUrl("https://www.linkedin.com/in/jake")).toBe("linkedin");
  });

  it("accepts a scheme-less address and ignores case and spaces", () => {
    expect(brandForUrl("github.com/jake")).toBe("github");
    expect(brandForUrl("  LinkedIn.com/in/jake ")).toBe("linkedin");
  });

  it("does not match look-alike hosts or other sites", () => {
    for (const u of [
      "https://notgithub.com/jake",
      "https://github.com.evil.io/jake",
      "https://example.com/github.com",
      "https://mylinkedin.com",
      "https://gitlab.com/jake",
    ]) {
      expect(brandForUrl(u), u).toBeNull();
    }
  });

  it("gives null for empty, missing, mailto and tel links", () => {
    for (const u of [undefined, "", "   ", "mailto:jake@github.com", "tel:+15551234567", "http://"]) {
      expect(brandForUrl(u), String(u)).toBeNull();
    }
  });
});

describe("iconToken", () => {
  it("maps the reserved link texts", () => {
    expect(iconToken(":link:")).toEqual({ icon: "link", label: "Link" });
    expect(iconToken(":github:")).toEqual({ icon: "github", label: "GitHub" });
    expect(iconToken(" :linkedin: ")).toEqual({ icon: "linkedin", label: "LinkedIn" });
  });

  it("leaves ordinary and unknown text alone", () => {
    for (const t of ["GitHub", "link", ":unknown:", ":link", "see :link: here", ""]) {
      expect(iconToken(t), t).toBeNull();
    }
  });
});

describe("iconLinksToText", () => {
  it("spells icon links out for exports", () => {
    expect(iconLinksToText("Gitlytics [:github:](https://github.com/me/g) and [:link:](https://x.io)")).toBe(
      "Gitlytics [GitHub](https://github.com/me/g) and [Link](https://x.io)"
    );
  });

  it("leaves normal links, unknown tokens and escaped brackets alone", () => {
    const same = "[site](https://x.io) [:nope:](https://x.io) \\[:link:](https://x.io)";
    expect(iconLinksToText(same)).toBe(same);
  });
});
