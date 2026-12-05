import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Ellipsis,
  Library,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useResumeStore } from "../../store/resumeStore";
import type { BankItem, SectionKind } from "../../store/schema";
import { bankItemDisplayLabel } from "../../store/bankLabel";
import { useUiStore } from "../../store/uiStore";
import { AutoTextarea } from "../AutoTextarea";
import { confirmAction } from "../confirmStore";
import { Button, IconButton, Menu, MenuItem, MenuLabel, MenuSeparator, Modal } from "../ui";
import { SECTION_KINDS } from "../../store/sectionKinds";
import { BankImporter } from "./BankImporter";

/**
 * Bank CRUD in the sidebar (9.1, design §4.5). Entries are listed as cards
 * filtered by section kind; editing happens in a modal because an entry has
 * more fields than the narrow sidebar can hold. Edits apply live, like every
 * other edit in the app. The kind filter, open entry and importer are
 * panel-local state: nothing here is persisted.
 */
export function BankPanel() {
  const bank = useResumeStore((s) => s.bank);
  const variants = useResumeStore((s) => s.variants);
  const addBankItem = useResumeStore((s) => s.addBankItem);
  const request = useUiStore((s) => s.bankSelection);
  const clearRequest = useUiStore((s) => s.clearBankSelection);
  const [kind, setKind] = useState<SectionKind>("experience");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // "Edit in bank" on a linked item asks for one entry to be opened. Consume
  // the request so it does not re-apply on a later mount.
  useEffect(() => {
    if (!request) return;
    setKind(request.kind);
    setEditingId(request.id);
    clearRequest();
  }, [request, clearRequest]);

  // How many variant items stay linked (not detached) to each entry.
  const linkedCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of variants)
      for (const s of v.sections)
        for (const i of s.items)
          if (i.link && !i.link.detached)
            counts.set(i.link.bankId, (counts.get(i.link.bankId) ?? 0) + 1);
    return counts;
  }, [variants]);

  const entries = bank.filter((b) => b.kind === kind);
  const editing = bank.find((b) => b.id === editingId) ?? null;
  const kindLabel = SECTION_KINDS.find((k) => k.kind === kind)?.label ?? kind;

  return (
    <div className="bank-panel">
      {bank.length === 0 ? (
        <div className="empty-state">
          <Library />
          <h3>Item bank is empty</h3>
          <p>
            Store wording once and link it into several variants. Editing a bank entry
            updates every variant that links to it.
          </p>
          <Button variant="primary" size="sm" onClick={() => setImporting(true)}>
            <Upload />
            Import from a variant
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setEditingId(addBankItem(kind))}>
            <Plus />
            New entry
          </Button>
        </div>
      ) : (
        <>
          <div className="sidebar-heading">
            <select
              className="inline-select"
              aria-label="Section kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as SectionKind)}
            >
              {SECTION_KINDS.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.label} ({bank.filter((b) => b.kind === k.kind).length})
                </option>
              ))}
            </select>
            <IconButton label="Import items from a variant" onClick={() => setImporting(true)}>
              <Upload />
            </IconButton>
          </div>
          {entries.length === 0 && (
            <p className="sidebar-empty">No {kindLabel.toLowerCase()} entries yet.</p>
          )}
          {entries.map((entry) => (
            <BankCard
              key={entry.id}
              entry={entry}
              linked={linkedCount.get(entry.id) ?? 0}
              onEdit={() => setEditingId(entry.id)}
            />
          ))}
          <Button variant="outline" className="dashed-button" onClick={() => setEditingId(addBankItem(kind))}>
            <Plus />
            New {kindLabel.toLowerCase()} entry
          </Button>
        </>
      )}

      <Modal
        open={editing !== null}
        onOpenChange={(open) => !open && setEditingId(null)}
        title={editing ? bankItemDisplayLabel(editing) : ""}
        description="Changes apply right away to every variant linked to this entry. Detached copies keep their own wording."
        wide
        footer={
          editing && (
            <>
              <EntryDeleteButton entry={editing} onDeleted={() => setEditingId(null)} />
              <span className="modal-footer-spacer" />
              <Button variant="primary" onClick={() => setEditingId(null)}>
                Done
              </Button>
            </>
          )
        }
      >
        {editing && <BankItemEditor item={editing} />}
      </Modal>

      <Modal
        open={importing}
        onOpenChange={setImporting}
        title="Import items to the bank"
        description="Each selected item becomes a bank entry and is linked back in its variant. Items already linked are skipped."
        wide
      >
        <BankImporter onDone={() => setImporting(false)} />
      </Modal>
    </div>
  );
}

function BankCard({
  entry,
  linked,
  onEdit,
}: {
  entry: BankItem;
  linked: number;
  onEdit: () => void;
}) {
  const duplicate = useResumeStore((s) => s.duplicateBankItem);
  const remove = useResumeStore((s) => s.deleteBankItem);
  const addItemFromBank = useResumeStore((s) => s.addItemFromBank);
  const sections = useResumeStore(
    (s) => s.variants.find((v) => v.id === s.currentVariantId)?.sections
  );
  const targets = (sections ?? []).filter((s) => s.kind === entry.kind);
  const label = bankItemDisplayLabel(entry);
  const sub = [entry.subheading, entry.dateRange].filter(Boolean).join(" · ");

  return (
    <div className="bank-card">
      <div className="bank-card-title">
        <button type="button" className="bank-card-open" onClick={onEdit} title="Edit entry">
          {label}
        </button>
        <Menu trigger={<IconButton label={`Actions for ${label}`}><Ellipsis /></IconButton>}>
          <MenuItem icon={<Pencil />} onSelect={onEdit}>
            Edit wording
          </MenuItem>
          <MenuItem icon={<Copy />} onSelect={() => duplicate(entry.id)}>
            Duplicate
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} danger onSelect={() => void deleteEntry(entry, remove)}>
            Delete
          </MenuItem>
        </Menu>
      </div>
      {sub && <div className="bank-card-sub">{sub}</div>}
      <div className="bank-card-footer">
        <span>
          <Link2 />
          {linked} linked · {entry.bullets.length} {entry.bullets.length === 1 ? "bullet" : "bullets"}
        </span>
        <Menu
          trigger={
            <IconButton
              label={targets.length ? "Add to this variant" : `No ${entry.kind} section in this variant`}
              disabled={targets.length === 0}
            >
              <Plus />
            </IconButton>
          }
        >
          <MenuLabel>Add to section</MenuLabel>
          {targets.map((s) => (
            <MenuItem key={s.id} onSelect={() => addItemFromBank(s.id, entry.id)}>
              {s.title || "Untitled section"}
            </MenuItem>
          ))}
        </Menu>
      </div>
    </div>
  );
}

async function deleteEntry(entry: BankItem, remove: (id: string) => BankItem | null) {
  const ok = await confirmAction({
    title: `Delete "${bankItemDisplayLabel(entry)}"?`,
    description:
      "Items in variants that use this entry keep their current wording as local copies. You can undo from the notification.",
    confirmLabel: "Delete entry",
    danger: true,
  });
  if (ok) remove(entry.id); // the store pushes the undo toast
  return ok;
}

function EntryDeleteButton({ entry, onDeleted }: { entry: BankItem; onDeleted: () => void }) {
  const remove = useResumeStore((s) => s.deleteBankItem);
  return (
    <Button
      variant="ghost"
      className="text-danger"
      onClick={async () => {
        if (await deleteEntry(entry, remove)) onDeleted();
      }}
    >
      <Trash2 />
      Delete entry
    </Button>
  );
}

function BankItemEditor({ item }: { item: BankItem }) {
  const update = useResumeStore((s) => s.updateBankItem);
  const rename = useResumeStore((s) => s.renameBankItemLabel);
  const isSkills = item.kind === "skills";

  const field = (
    name: string,
    value: string | undefined,
    onChange: (v: string) => void,
    placeholder?: string
  ) => (
    <label className="field">
      <span className="input-label">{name}</span>
      <input
        className="dialog-input"
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );

  return (
    <div className="bank-editor">
      {field("Label", item.label, (v) => rename(item.id, v), "Optional, shown only in the bank")}
      {isSkills ? (
        <>
          {field("Category", item.heading, (v) => update(item.id, { heading: v }))}
          <SkillsItemsField item={item} />
        </>
      ) : (
        <>
          {field("Heading", item.heading, (v) => update(item.id, { heading: v }))}
          <div className="field-pair">
            {field("Subheading", item.subheading, (v) => update(item.id, { subheading: v }))}
            {field("Dates", item.dateRange, (v) => update(item.id, { dateRange: v }))}
          </div>
          {field("Location", item.location, (v) => update(item.id, { location: v }))}
          <BankBulletList bankId={item.id} bullets={item.bullets} />
        </>
      )}
    </div>
  );
}

/** Skills convention: first bullet holds the comma-separated items. */
function SkillsItemsField({ item }: { item: BankItem }) {
  const addBullet = useResumeStore((s) => s.addBankBullet);
  const updateBullet = useResumeStore((s) => s.updateBankBullet);
  const first = item.bullets[0];
  return (
    <label className="field">
      <span className="input-label">Skills (comma separated)</span>
      <AutoTextarea
        className="dialog-input"
        value={first?.text ?? ""}
        onChange={(e) => {
          const id = first?.id ?? addBullet(item.id);
          if (id) updateBullet(item.id, id, e.target.value);
        }}
      />
    </label>
  );
}

function BankBulletList({ bankId, bullets }: { bankId: string; bullets: BankItem["bullets"] }) {
  const add = useResumeStore((s) => s.addBankBullet);
  const update = useResumeStore((s) => s.updateBankBullet);
  const remove = useResumeStore((s) => s.deleteBankBullet);
  const reorder = useResumeStore((s) => s.reorderBankBullets);

  // Up/down buttons rather than drag inside a modal: keyboard accessible and
  // no nested drag contexts.
  const move = (index: number, delta: -1 | 1) => {
    const ids = bullets.map((b) => b.id);
    const to = index + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    reorder(bankId, ids);
  };

  return (
    <div className="field">
      <span className="input-label">Bullets</span>
      <ul className="bank-bullets">
        {bullets.map((b, i) => (
          <li key={b.id} className={b.hidden ? "hidden-node" : ""}>
            <span className="bullet-dot" aria-hidden="true" />
            <AutoTextarea
              className="auto-text"
              aria-label="Bullet text"
              value={b.text}
              placeholder="Describe an achievement…"
              onChange={(e) => update(bankId, b.id, e.target.value)}
            />
            <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp />
            </IconButton>
            <IconButton label="Move down" disabled={i === bullets.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown />
            </IconButton>
            <IconButton label="Delete bullet" onClick={() => remove(bankId, b.id)}>
              <Trash2 />
            </IconButton>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-ghost btn-sm add-bullet" onClick={() => add(bankId)}>
        <Plus />
        Add bullet
      </button>
    </div>
  );
}
