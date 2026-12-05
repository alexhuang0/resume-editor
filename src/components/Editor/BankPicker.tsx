import { useMemo } from "react";
import { Check, Library } from "lucide-react";
import { bankIdsInUse } from "../../store/bankIdsInUse";
import { bankItemDisplayLabel } from "../../store/bankLabel";
import { useResumeStore } from "../../store/resumeStore";
import type { Section } from "../../store/schema";
import { Menu, MenuItem, MenuLabel } from "../ui";

type Props = { section: Section };

/**
 * "From bank" picker (9.3). Lists bank entries whose kind matches the section
 * and marks the ones already used somewhere in the active variant. The mark is
 * a hint only: an entry can be added again.
 */
export function BankPicker({ section }: Props) {
  const bank = useResumeStore((s) => s.bank);
  // Selects an existing object (or undefined), so the selector is
  // reference-stable. The derived Set is built in useMemo, not in the selector.
  const variant = useResumeStore((s) =>
    s.variants.find((v) => v.id === s.currentVariantId)
  );
  const addItemFromBank = useResumeStore((s) => s.addItemFromBank);

  const entries = useMemo(
    () => bank.filter((b) => b.kind === section.kind),
    [bank, section.kind]
  );
  const inUse = useMemo(() => bankIdsInUse(variant), [variant]);

  return (
    <Menu
      align="start"
      trigger={
        <button type="button" className="btn btn-ghost btn-sm">
          <Library />
          From bank
        </button>
      }
    >
      <MenuLabel>{section.kind} entries</MenuLabel>
      {entries.length === 0 ? (
        <div className="menu-empty">No {section.kind} entries in the bank yet.</div>
      ) : (
        entries.map((entry) => (
          <MenuItem
            key={entry.id}
            icon={inUse.has(entry.id) ? <Check /> : <span className="menu-icon-spacer" />}
            title={inUse.has(entry.id) ? "Already used in this variant" : undefined}
            onSelect={() => addItemFromBank(section.id, entry.id)}
          >
            {bankItemDisplayLabel(entry)}
          </MenuItem>
        ))
      )}
    </Menu>
  );
}
