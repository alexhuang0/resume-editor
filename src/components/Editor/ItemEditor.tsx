import { memo, useMemo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Ellipsis,
  GitFork,
  GripVertical,
  Library,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  TriangleAlert,
  Trash2,
  Unlink,
  Upload,
} from "lucide-react";
import { bulletRowActions } from "../../store/bulletRowActions";
import { isOrphaned, linkState, overlayHiddenBullets } from "../../store/resolve";
import { findRawItem, useRawItem, useResumeStore } from "../../store/resumeStore";
import type { Bullet, Item } from "../../store/schema";
import { useUiStore } from "../../store/uiStore";
import { AutoTextarea } from "../AutoTextarea";
import { IconButton, Menu, MenuItem, MenuSeparator } from "../ui";
import { HideToggle } from "./HideToggle";
import { BulletList } from "./BulletList";

type Props = {
  sectionId: string;
  item: Item;
  isSkills: boolean;
};

const NO_BULLETS: Bullet[] = [];

/**
 * The item's content. Memoized and free of `useSortable`: that hook re-renders
 * its caller whenever dnd-kit's contexts update, so it lives in the thin shell
 * below and only an empty wrapper and a drag handle pay for those wake-ups.
 */
const ItemBody = memo(function ItemBody({ sectionId, item, isSkills }: Props) {
  // `item` is the resolved view; the raw item carries the link state.
  const raw = useRawItem(sectionId, item.id);
  const update = useResumeStore((s) => s.updateItem);
  const toggle = useResumeStore((s) => s.toggleItemHidden);
  const remove = useResumeStore((s) => s.deleteItem);
  const dup = useResumeStore((s) => s.duplicateItem);
  const add = useResumeStore((s) => s.addItem);
  const insertItem = useResumeStore((s) => s.insertItem);
  const detach = useResumeStore((s) => s.detachItem);
  const resync = useResumeStore((s) => s.resyncItem);
  const pushItem = useResumeStore((s) => s.pushItemToBank);
  const promote = useResumeStore((s) => s.promoteItemToBank);
  const fork = useResumeStore((s) => s.forkItemToNewBankItem);
  const dropLink = useResumeStore((s) => s.dropItemLink);
  const setFocus = useUiStore((s) => s.setFocus);
  const collapsed = useUiStore((s) => !!s.collapsedItems[item.id]);
  const toggleCollapsed = useUiStore((s) => s.toggleItemCollapsed);
  const pushToast = useUiStore((s) => s.pushToast);
  const openInBank = useUiStore((s) => s.openInBank);
  const bankEntry = useResumeStore((s) =>
    raw?.link ? s.bank.find((b) => b.id === raw.link!.bankId) : undefined
  );

  // Safety net (design §4.2): a link whose bank entry is gone. Boolean
  // selector, so the row only re-renders when the answer flips.
  const orphaned = useResumeStore((s) =>
    raw ? isOrphaned(raw, s.bank) : false
  );

  const state = raw ? linkState(raw) : "local";
  // Inputs are always editable. A wording edit on a linked item auto-detaches
  // it in the store (withAutoDetach, Req 7.1), so no read-only state is needed.
  const isLinked = state === "linked";
  const isDetached = state === "detached";

  // Linked item with its entry present: bullet delete becomes hide, Duplicate
  // is off, and overlay-hidden bullets (absent from `item.bullets`) are listed
  // for un-hiding.
  const bulletsLinked = bulletRowActions(raw, bankEntry).linked;
  // Memoized: `overlayHiddenBullets` returns fresh copies, which would hand the
  // (memoized) bullet list a new prop on every render.
  const hiddenBullets = useMemo(
    () => (raw && bankEntry && bulletsLinked ? overlayHiddenBullets(raw, bankEntry) : NO_BULLETS),
    [raw, bankEntry, bulletsLinked]
  );

  const onFocus = () => setFocus({ kind: "item", sectionId, itemId: item.id });

  // Doubles as the chevron's accessible name, so a collapsed item stays
  // identifiable to a screen reader (3.1).
  const label = item.heading || (isSkills ? "Skill row" : "Item");

  const handleDelete = () => {
    const r = useResumeStore.getState();
    const variant = r.variants.find((v) => v.id === r.currentVariantId);
    const section = variant?.sections.find((s) => s.id === sectionId);
    const index = section?.items.findIndex((i) => i.id === item.id) ?? -1;
    // `item` is the resolved view; undo must restore the RAW item, or a linked
    // item would come back with the bank wording inlined (breaks 5.4).
    // `remove` returns the raw item it took out of the store.
    const snapshot = remove(sectionId, item.id);
    if (!snapshot) return;
    pushToast({
      message: isSkills ? "Skill row deleted" : "Item deleted",
      undo: () => {
        if (index >= 0) insertItem(sectionId, snapshot, index);
      },
    });
  };

  const openEntry = () =>
    openInBank(bankEntry ? { kind: bankEntry.kind, id: bankEntry.id } : null);

  const field = (
    key: "heading" | "subheading" | "location" | "dateRange",
    placeholder: string,
    className = ""
  ) => (
    <AutoTextarea
      singleLine
      className={`auto-text ${className}`}
      aria-label={placeholder}
      placeholder={placeholder}
      value={item[key] ?? ""}
      onChange={(e) => update(sectionId, item.id, { [key]: e.target.value })}
      onFocus={onFocus}
    />
  );

  return (
    <div className="item-block">
      <div className="item-title-row">
        <IconButton
          label={`${collapsed ? "Expand" : "Collapse"} ${label}`}
          aria-expanded={!collapsed}
          onClick={() => toggleCollapsed(item.id)}
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}
        </IconButton>
        {field("heading", isSkills ? "Category" : "Heading", "item-heading")}
        {orphaned ? (
          <span
            className="bank-badge missing"
            title="The bank entry this item was linked to no longer exists. Use the menu to fork or drop the link."
          >
            <TriangleAlert />
            Entry missing
          </span>
        ) : isLinked ? (
          <button
            type="button"
            className="bank-badge"
            title="Linked: wording comes from the bank and updates every variant that uses it. Editing here makes a detached copy. Click to open the entry."
            onClick={openEntry}
          >
            <Link2 />
            Linked
          </button>
        ) : isDetached ? (
          <span
            className="bank-badge detached"
            title="Detached: a local copy with its own wording. It remembers its bank entry, so you can resync or push."
          >
            <Unlink />
            Detached
          </span>
        ) : null}
        <HideToggle hidden={item.hidden} onToggle={() => toggle(sectionId, item.id)} />
        <Menu trigger={<IconButton label={`${label} actions`}><Ellipsis /></IconButton>}>
          <MenuItem icon={<Plus />} onSelect={() => add(sectionId, item.id)}>
            Insert {isSkills ? "row" : "item"} below
          </MenuItem>
          <MenuItem icon={<Copy />} onSelect={() => dup(sectionId, item.id)}>
            Duplicate
          </MenuItem>
          <MenuSeparator />
          {state === "local" && (
            <MenuItem icon={<Library />} onSelect={() => promote(sectionId, item.id)}>
              Add to bank
            </MenuItem>
          )}
          {isLinked && !orphaned && (
            <>
              <MenuItem icon={<Pencil />} onSelect={openEntry}>
                Edit in bank
              </MenuItem>
              <MenuItem icon={<Unlink />} onSelect={() => detach(sectionId, item.id)}>
                Detach from bank
              </MenuItem>
            </>
          )}
          {isDetached && bankEntry && (
            <>
              <MenuItem
                icon={<RotateCcw />}
                title="Discard local wording and re-link to the bank"
                onSelect={() => resync(sectionId, item.id)}
              >
                Resync from bank
              </MenuItem>
              <MenuItem
                icon={<Upload />}
                title="Overwrite the bank entry with this item's wording"
                onSelect={() => pushItem(sectionId, item.id)}
              >
                Push wording to bank
              </MenuItem>
            </>
          )}
          {(isDetached || (orphaned && isLinked)) && (
            <MenuItem
              icon={<GitFork />}
              title="Save this item as a new bank entry and link to it"
              onSelect={() => fork(sectionId, item.id)}
            >
              Fork to new entry
            </MenuItem>
          )}
          {orphaned && (
            <MenuItem
              icon={<Unlink />}
              title="Remove the broken link and keep this item as a local copy"
              onSelect={() => dropLink(sectionId, item.id)}
            >
              Drop broken link
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} danger onSelect={handleDelete}>
            Delete {isSkills ? "row" : "item"}
          </MenuItem>
        </Menu>
      </div>
      {/* Collapsed hides the fields and the bullets only (3.1). The title row
          stays mounted, so the heading, the drag handle and every action
          keep working on a collapsed item. Nothing here touches the resume
          data, so the preview and the print output are unaffected (3.5). */}
      {!collapsed &&
        (isSkills ? (
          <div className="item-body">
            {/* `item` is the resolved view, so bullets[0] is the bank bullet
                on a linked row (raw storage has none). updateBullet
                auto-detaches and edits the baked copy of that same id. */}
            <AutoTextarea
              className="auto-text item-skills"
              aria-label="Skills, comma separated"
              placeholder="Comma-separated skills"
              value={item.bullets[0]?.text ?? ""}
              onChange={(e) => {
                const { updateBullet, addBullet } = useResumeStore.getState();
                const bulletId = item.bullets[0]?.id;
                if (bulletId) {
                  updateBullet(sectionId, item.id, bulletId, e.target.value);
                } else {
                  // No bullet yet: create one and write the keystroke into it.
                  const id = addBullet(sectionId, item.id);
                  if (id) updateBullet(sectionId, item.id, id, e.target.value);
                }
              }}
              onFocus={onFocus}
            />
          </div>
        ) : (
          <div className="item-body">
            <div className="item-meta">
              {field("subheading", "Subheading")}
              {field("dateRange", "Dates", "item-date")}
            </div>
            <div className="item-meta">{field("location", "Location")}</div>
            <BulletList
              sectionId={sectionId}
              itemId={item.id}
              bullets={item.bullets}
              linked={bulletsLinked}
              hiddenBullets={hiddenBullets}
            />
          </div>
        ))}
    </div>
  );
});

/** The sortable shell: drag wiring, link-state marker and focus, nothing heavy. */
function ItemEditorImpl({ sectionId, item, isSkills }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const setFocus = useUiStore((s) => s.setFocus);
  // A string, so the selector is reference-stable and only changes with the state.
  const state = useResumeStore((s) => {
    const raw = findRawItem(
      s.variants.find((v) => v.id === s.currentVariantId) ?? s.variants[0],
      sectionId,
      item.id
    );
    return raw ? linkState(raw) : "local";
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-link-state={state}
      className={`sortable-row${isDragging ? " is-dragging" : ""}${item.hidden ? " hidden-node" : ""}`}
      onFocus={() => setFocus({ kind: "item", sectionId, itemId: item.id })}
    >
      <button type="button" className="drag-handle" aria-label="Drag to reorder" title="Drag to reorder" {...attributes} {...listeners}>
        <GripVertical />
      </button>
      <ItemBody sectionId={sectionId} item={item} isSkills={isSkills} />
    </div>
  );
}

/** Re-renders only when its own item changes, not on every keystroke elsewhere. */
export const ItemEditor = memo(ItemEditorImpl);
