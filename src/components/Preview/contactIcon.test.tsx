import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ResumePreview } from "./ResumePreview";
import { isPhoneField } from "../../utils/contact";
import type { Resume } from "../../store/schema";

function resumeWith(fields: Resume["header"]["fields"]): Resume {
  return {
    schemaVersion: 3,
    id: "r1",
    name: "Test",
    updatedAt: "2024-01-01T00:00:00.000Z",
    header: { fullName: "Jake Ryan", fields },
    sections: [],
  };
}

describe("isPhoneField", () => {
  it("recognizes common phone formats", () => {
    for (const s of ["(555) 123-4567", "+1 555 123 4567", "555.123.4567", "5551234567"]) {
      expect(isPhoneField(s), s).toBe(true);
    }
  });

  it("rejects emails, links, years, and addresses", () => {
    for (const s of ["jake@su.edu", "linkedin.com/in/jake", "2021", "Ithaca, NY 14850", ""]) {
      expect(isPhoneField(s), s).toBe(false);
    }
  });

  it("treats any tel: link as a phone regardless of label", () => {
    expect(isPhoneField("Call me", "tel:+15551234567")).toBe(true);
  });
});

describe("contact line phone icon", () => {
  it("puts one decorative icon before the phone number only", () => {
    const html = renderToStaticMarkup(
      <ResumePreview
        resume={resumeWith([
          { id: "a", label: "123-456-7890" },
          { id: "b", label: "jake@su.edu", url: "mailto:jake@su.edu" },
        ])}
      />
    );
    expect(html.match(/r-contact-icon/g)).toHaveLength(1);
    expect(html).toContain('aria-hidden="true"');
    // Icon precedes the number it decorates.
    expect(html.indexOf("r-contact-icon")).toBeLessThan(html.indexOf("123-456-7890"));
  });
});

describe("contact line brand icons", () => {
  const render = (fields: Resume["header"]["fields"]) =>
    renderToStaticMarkup(<ResumePreview resume={resumeWith(fields)} />);

  it("puts the GitHub and LinkedIn marks before their labels, chosen by link host", () => {
    const html = render([
      { id: "a", label: "GitHub", url: "https://github.com/jake" },
      { id: "b", label: "LinkedIn", url: "https://linkedin.com/in/jake" },
    ]);
    expect(html).toContain('data-icon="github"');
    expect(html).toContain('data-icon="linkedin"');
    expect(html.indexOf('data-icon="github"')).toBeLessThan(html.indexOf(">GitHub<"));
    expect(html.indexOf('data-icon="linkedin"')).toBeLessThan(html.indexOf(">LinkedIn<"));
    // Decorative only, and the label text is still real text.
    expect(html.match(/aria-hidden="true"/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("picks the logo whatever the label says", () => {
    expect(render([{ id: "a", label: "github.com/jake", url: "https://github.com/jake" }])).toContain(
      'data-icon="github"'
    );
  });

  it("adds no icon to other links, or to a label that only mentions GitHub", () => {
    const html = render([
      { id: "a", label: "My GitHub", url: "https://example.com/me" },
      { id: "b", label: "GitHub" },
    ]);
    expect(html).not.toContain("data-icon");
  });
});
