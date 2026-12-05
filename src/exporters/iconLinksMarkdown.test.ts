import { describe, expect, it } from "vitest";
import { resumeToMarkdown } from "./toMarkdown";
import type { Resume } from "../store/schema";

const resume: Resume = {
  schemaVersion: 3,
  id: "r",
  name: "T",
  updatedAt: "2024-01-01T00:00:00.000Z",
  header: { fullName: "Jake", fields: [] },
  sections: [
    {
      id: "s",
      kind: "projects",
      title: "Projects",
      items: [
        {
          id: "i",
          heading: "Gitlytics [:github:](https://github.com/jake/gitlytics)",
          subheading: "Python",
          bullets: [{ id: "b", text: "Live at [:link:](https://gitlytics.dev)" }],
        },
      ],
    },
  ],
};

describe("Markdown export", () => {
  it("spells icon-only links out as readable links", () => {
    const md = resumeToMarkdown(resume);
    expect(md).toContain("[GitHub](https://github.com/jake/gitlytics)");
    expect(md).toContain("[Link](https://gitlytics.dev)");
    expect(md).not.toContain(":github:");
    expect(md).not.toContain(":link:");
  });
});
