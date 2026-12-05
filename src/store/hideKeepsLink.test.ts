// Hiding a bullet is a per-variant choice: it must never unlink an item or
// change the bank.
import { beforeEach, describe, expect, it } from "vitest";
import { linkState } from "./resolve";
import { makeSeedResume } from "./seed";
import { useResumeStore } from "./resumeStore";
import type { BankItem } from "./schema";

const entry: BankItem = {
  id: "bank1",
  kind: "experience",
  heading: "Bank Co",
  bullets: [
    { id: "b1", text: "one" },
    { id: "b2", text: "two" },
  ],
  updatedAt: "2024-01-01T00:00:00.000Z",
};
const s = () => useResumeStore.getState();
let sectionId: string;
const item = () => s().variants[0].sections.find((x) => x.id === sectionId)!.items[0];

beforeEach(() => {
  const seed = makeSeedResume("T");
  sectionId = seed.sections[0].id;
  seed.sections[0].items = [{ id: "i1", link: { bankId: "bank1" }, bullets: [] }];
  useResumeStore.setState({ variants: [seed], currentVariantId: seed.id, bank: [entry] });
});

describe("hiding a bullet on a linked item", () => {
  it("keeps the item linked, writes only the overlay and leaves the bank alone", () => {
    const bank = s().bank;
    s().toggleBulletHidden(sectionId, "i1", "b1");
    expect(linkState(item())).toBe("linked");
    expect(item().hiddenBulletIds).toEqual(["b1"]);
    expect(item().bullets).toEqual([]);
    expect(s().bank).toBe(bank);
  });

  it("un-hiding clears the overlay and stays linked", () => {
    s().toggleBulletHidden(sectionId, "i1", "b1");
    s().toggleBulletHidden(sectionId, "i1", "b1");
    expect(linkState(item())).toBe("linked");
    expect("hiddenBulletIds" in item()).toBe(false);
  });
});

describe("hiding survives detach, resync and push", () => {
  it("resync after detach keeps the bullet hidden", () => {
    s().toggleBulletHidden(sectionId, "i1", "b2");
    s().detachItem(sectionId, "i1");
    s().resyncItem(sectionId, "i1");
    expect(linkState(item())).toBe("linked");
    expect(item().hiddenBulletIds).toEqual(["b2"]);
  });

  it("push after detach keeps the bank's bullet visible and the variant's hidden", () => {
    s().toggleBulletHidden(sectionId, "i1", "b2");
    s().detachItem(sectionId, "i1");
    s().updateBullet(sectionId, "i1", "b1", "reworded");
    s().pushItemToBank(sectionId, "i1");
    expect(s().bank[0].bullets.map((b) => ({ id: b.id, text: b.text, hidden: b.hidden }))).toEqual([
      { id: "b1", text: "reworded", hidden: undefined },
      { id: "b2", text: "two", hidden: undefined },
    ]);
    expect(item().hiddenBulletIds).toEqual(["b2"]);
  });
});
