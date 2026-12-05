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
