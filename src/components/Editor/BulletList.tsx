import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo, useMemo } from "react";
import { Copy, Ellipsis, Eye, GripVertical, Plus, Trash2 } from "lucide-react";
import { useResumeStore } from "../../store/resumeStore";
import type { Bullet } from "../../store/schema";
import { useUiStore } from "../../store/uiStore";
import { AutoTextarea } from "../AutoTextarea";
import { ROW_DRAG_OPTIONS } from "../dndSensors";
import { IconButton, Menu, MenuItem, MenuSeparator } from "../ui";
import { HideToggle } from "./HideToggle";

type Props = {
  sectionId: string;
  itemId: string;
  bullets: Bullet[];
  /** Linked item (entry present): delete becomes hide, Duplicate is off (task 8.3). */
  linked?: boolean;
  /** Bullets this variant's overlay hides; resolved lists omit them. */
  hiddenBullets?: Bullet[];
};

const EMPTY_BULLETS: Bullet[] = [];

type RowProps = {
  bullet: Bullet;
  sectionId: string;
  itemId: string;
  linked: boolean;
};

/**
 * The row's content: text, hide toggle, menu. Memoized, with props that only
 * change when this bullet (or the item's link state) does. It deliberately
 * does NOT call `useSortable`: that hook re-renders its caller whenever the
 * surrounding dnd-kit contexts update, which turned every keystroke into a
 * re-render of every row's textarea and menu. Keeping it in the shell below
 * means those wake-ups only touch an `<li>` and a drag handle.
 */
const BulletBody = memo(function BulletBody({ bullet, sectionId, itemId, linked }: RowProps) {
  const update = useResumeStore((s) => s.updateBullet);
  const remove = useResumeStore((s) => s.deleteBullet);
  const dup = useResumeStore((s) => s.duplicateBullet);
  const add = useResumeStore((s) => s.addBullet);
  const insertBullet = useResumeStore((s) => s.insertBullet);
  const toggle = useResumeStore((s) => s.toggleBulletHidden);
  const pushToast = useUiStore((s) => s.pushToast);

  const handleDelete = () => {
    // Capture position before delete so undo can restore it.
    const r = useResumeStore.getState();
    const variant = r.variants.find((v) => v.id === r.currentVariantId);
    const section = variant?.sections.find((s) => s.id === sectionId);
    const item = section?.items.find((i) => i.id === itemId);
    const index = item?.bullets.findIndex((b) => b.id === bullet.id) ?? -1;
    // Linked bullets never get here: they offer hide instead of delete.
    if (index < 0) return;
    const snapshot = remove(sectionId, itemId, bullet.id);
    if (!snapshot) return;
    pushToast({
      message: "Bullet deleted",
      undo: () => {
        if (index >= 0) insertBullet(sectionId, itemId, snapshot, index);
      },
    });
  };

  return (
    <div className="bullet-row">
      <span className="bullet-dot" aria-hidden="true" />
      <AutoTextarea
        className="auto-text"
        aria-label="Bullet text"
        placeholder="Describe an achievement…"
        value={bullet.text}
        onChange={(e) => update(sectionId, itemId, bullet.id, e.target.value)}
      />
      <div className="row-actions">
        {/* On a linked item this toggles the variant overlay. `bullet.hidden`
            is the BANK's flag, which the overlay cannot clear, so a bullet the
            bank hid keeps its dimmed look here; it can only be un-hidden in
            the Bank. Hiding it here moves it to the "hidden in this variant"
            list. */}
        <HideToggle
          hidden={bullet.hidden}
          title={linked ? "Hide in this variant" : undefined}
          onToggle={() => toggle(sectionId, itemId, bullet.id)}
        />
        <Menu trigger={<IconButton label="Bullet actions"><Ellipsis /></IconButton>}>
          <MenuItem icon={<Plus />} onSelect={() => add(sectionId, itemId, bullet.id)}>
            Insert below
          </MenuItem>
          <MenuItem
            icon={<Copy />}
            disabled={linked}
            title={linked ? "Edit in the bank or detach to duplicate bullets" : undefined}
            onSelect={() => dup(sectionId, itemId, bullet.id)}
          >
            Duplicate
          </MenuItem>
          {!linked && (
            <>
              <MenuSeparator />
              <MenuItem icon={<Trash2 />} danger onSelect={handleDelete}>
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
    </div>
  );
});

/** The sortable shell: owns `useSortable` and renders only the `<li>` and handle. */
function BulletRow({ bullet, sectionId, itemId, linked }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: bullet.id });
  const setFocus = useUiStore((s) => s.setFocus);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`sortable-row bullet-sortable${isDragging ? " is-dragging" : ""}${bullet.hidden ? " hidden-node" : ""}`}
      onFocus={() => setFocus({ kind: "bullet", sectionId, itemId, bulletId: bullet.id })}
    >
      <button type="button" className="drag-handle" aria-label="Drag to reorder" title="Drag to reorder" {...attributes} {...listeners}>
        <GripVertical />
      </button>
      <BulletBody bullet={bullet} sectionId={sectionId} itemId={itemId} linked={linked} />
    </li>
  );
}

function BulletListImpl({
  sectionId,
  itemId,
  bullets,
  linked = false,
  hiddenBullets = EMPTY_BULLETS,
}: Props) {
  const reorder = useResumeStore((s) => s.reorderBullets);
  const toggle = useResumeStore((s) => s.toggleBulletHidden);
  const add = useResumeStore((s) => s.addBullet);
  const sensors = useSensors(useSensor(PointerSensor, ROW_DRAG_OPTIONS));
  // Stable array: SortableContext rebuilds its context (and re-renders every
  // sortable row, bypassing React.memo) whenever `items` changes identity.
  const ids = useMemo(() => bullets.map((b) => b.id), [bullets]);

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = bullets.map((b) => b.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, String(active.id));
    reorder(sectionId, itemId, next);
  };

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="bullet-list">
            {bullets.map((b) => (
              <BulletRow
                key={b.id}
                bullet={b}
                sectionId={sectionId}
                itemId={itemId}
                linked={linked}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {linked && hiddenBullets.length > 0 && (
        <details className="hidden-bullets">
          <summary>{hiddenBullets.length} hidden in this variant</summary>
          <ul>
            {hiddenBullets.map((b) => (
              <li key={b.id}>
                <span className="hidden-bullet-text" title={b.text}>
                  {b.text}
                </span>
                <IconButton
                  label={`Unhide bullet: ${b.text.slice(0, 40)}`}
                  onClick={() => toggle(sectionId, itemId, b.id)}
                >
                  <Eye />
                </IconButton>
              </li>
            ))}
          </ul>
        </details>
      )}
      <button type="button" className="btn btn-ghost btn-sm add-bullet" onClick={() => add(sectionId, itemId)}>
        <Plus />
        Add bullet
      </button>
    </>
  );
}

export const BulletList = memo(BulletListImpl);
