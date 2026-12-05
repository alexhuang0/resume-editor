import { memo, useMemo } from "react";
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
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Ellipsis,
  GripVertical,
  Plus,
  Trash2,
} from "lucide-react";
import { useResumeStore } from "../../store/resumeStore";
import type { Section } from "../../store/schema";
import { useUiStore } from "../../store/uiStore";
import { AutoTextarea } from "../AutoTextarea";
import { ROW_DRAG_OPTIONS } from "../dndSensors";
import { IconButton, Menu, MenuItem, MenuSeparator } from "../ui";
import { BankPicker } from "./BankPicker";
import { HideToggle } from "./HideToggle";
import { ItemEditor } from "./ItemEditor";

type Props = { section: Section };

/**
 * The section's content (header row, items). Memoized and free of
 * `useSortable`, which lives in the thin shell below: that hook re-renders its
 * caller whenever dnd-kit's contexts update, and this body is the expensive part.
 */
const SectionBody = memo(function SectionBody({ section }: Props) {
  const rename = useResumeStore((s) => s.renameSection);
  const toggle = useResumeStore((s) => s.toggleSectionHidden);
  const remove = useResumeStore((s) => s.deleteSection);
  const dup = useResumeStore((s) => s.duplicateSection);
  const addSection = useResumeStore((s) => s.addSection);
  const insertSection = useResumeStore((s) => s.insertSection);
  const addItem = useResumeStore((s) => s.addItem);
  const reorderItems = useResumeStore((s) => s.reorderItems);
  const collapsed = useUiStore((s) => !!s.collapsedSections[section.id]);
  const toggleCollapsed = useUiStore((s) => s.toggleSectionCollapsed);
  const pushToast = useUiStore((s) => s.pushToast);

  const sensors = useSensors(
    useSensor(PointerSensor, ROW_DRAG_OPTIONS)
  );
  // Stable array so SortableContext's value (and every row) isn't rebuilt per render.
  const itemIds = useMemo(() => section.items.map((i) => i.id), [section.items]);

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = section.items.map((i) => i.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, String(active.id));
    reorderItems(section.id, next);
  };

  const isSkills = section.kind === "skills";

  const handleDelete = () => {
    const r = useResumeStore.getState();
    const variant = r.variants.find((v) => v.id === r.currentVariantId);
    const index = variant?.sections.findIndex((s) => s.id === section.id) ?? -1;
    // `section` is the resolved view (linked items carry bank wording). Undo
    // must restore the RAW section, which `remove` returns.
    const snapshot = remove(section.id);
    if (!snapshot) return;
    pushToast({
      message: `Section "${snapshot.title}" deleted`,
      undo: () => {
        if (index >= 0) insertSection(snapshot, index);
      },
    });
  };

  const title = section.title || "Untitled section";

  return (
    <div className="section-block">
      <div className="section-header">
        <IconButton
          label={`${collapsed ? "Expand" : "Collapse"} ${title}`}
          aria-expanded={!collapsed}
          onClick={() => toggleCollapsed(section.id)}
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}
        </IconButton>
        <AutoTextarea
          singleLine
          className="auto-text"
          aria-label="Section title"
          placeholder="Section title"
          value={section.title}
          onChange={(e) => rename(section.id, e.target.value)}
        />
        <span className="node-count" title={`${section.items.length} items`}>
          {section.items.length}
        </span>
        <HideToggle hidden={section.hidden} onToggle={() => toggle(section.id)} />
        <Menu trigger={<IconButton label={`${title} section actions`}><Ellipsis /></IconButton>}>
          <MenuItem icon={<Plus />} onSelect={() => addSection(section.kind, section.id)}>
            Insert section below
          </MenuItem>
          <MenuItem icon={<Copy />} onSelect={() => dup(section.id)}>
            Duplicate section
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} danger onSelect={handleDelete}>
            Delete section
          </MenuItem>
        </Menu>
      </div>
      {!collapsed && (
        <>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
              {section.items.map((it) => (
                <ItemEditor
                  key={it.id}
                  sectionId={section.id}
                  item={it}
                  isSkills={isSkills}
                />
              ))}
            </SortableContext>
          </DndContext>
          <div className="section-add-row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => addItem(section.id)}>
              <Plus />
              Add {isSkills ? "skill row" : "item"}
            </button>
            <BankPicker section={section} />
          </div>
        </>
      )}
    </div>
  );
});

/** The sortable shell: drag wiring and focus, nothing heavy. */
function SectionEditorImpl({ section }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });
  const setFocus = useUiStore((s) => s.setFocus);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sortable-row section-row${isDragging ? " is-dragging" : ""}${section.hidden ? " hidden-node" : ""}`}
      onFocus={() => setFocus({ kind: "section", sectionId: section.id })}
    >
      <button type="button" className="drag-handle" aria-label="Drag to reorder" title="Drag to reorder" {...attributes} {...listeners}>
        <GripVertical />
      </button>
      <SectionBody section={section} />
    </div>
  );
}

/** Re-renders only when its own section changed. */
export const SectionEditor = memo(SectionEditorImpl);
