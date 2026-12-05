import { memo, useMemo, useState } from "react";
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
  Copy,
  Ellipsis,
  Globe,
  GripVertical,
  Link2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Type,
} from "lucide-react";
import { useResumeStore, useCurrentResume } from "../../store/resumeStore";
import type { HeaderField } from "../../store/schema";
import { useUiStore } from "../../store/uiStore";
import { isPhoneField } from "../../utils/contact";
import { brandForUrl } from "../../utils/icons";
import { BrandIcon } from "../BrandIcons";
import { AutoTextarea } from "../AutoTextarea";
import { ROW_DRAG_OPTIONS } from "../dndSensors";
import { IconButton, Menu, MenuItem, MenuSeparator } from "../ui";
import { HideToggle } from "./HideToggle";

/** A hint icon for the kind of contact detail, guessed from its text and link. */
function FieldIcon({ field }: { field: HeaderField }) {
  const brand = brandForUrl(field.url);
  if (brand) return <BrandIcon name={brand} />;
  const url = field.url?.toLowerCase() ?? "";
  if (url.startsWith("mailto:") || field.label.includes("@")) return <Mail />;
  if (isPhoneField(field.label, field.url)) return <Phone />;
  if (url) return <Globe />;
  if (/,/.test(field.label)) return <MapPin />;
  return <Type />;
}

const HeaderFieldRow = memo(function HeaderFieldRow({ field }: { field: HeaderField }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: field.id });
  const update = useResumeStore((s) => s.updateHeaderField);
  const remove = useResumeStore((s) => s.deleteHeaderField);
  const insert = useResumeStore((s) => s.insertHeaderField);
  const add = useResumeStore((s) => s.addHeaderField);
  const duplicate = useResumeStore((s) => s.duplicateHeaderField);
  const toggle = useResumeStore((s) => s.toggleHeaderFieldHidden);
  const setFocus = useUiStore((s) => s.setFocus);
  const pushToast = useUiStore((s) => s.pushToast);
  const [showUrl, setShowUrl] = useState(false);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const onFocus = () => setFocus({ kind: "header-field", fieldId: field.id });

  const handleDelete = () => {
    const r = useResumeStore.getState();
    const variant = r.variants.find((v) => v.id === r.currentVariantId);
    const index = variant?.header.fields.findIndex((f) => f.id === field.id) ?? -1;
    const snapshot: HeaderField = { ...field };
    remove(field.id);
    pushToast({
      message: "Contact field deleted",
      undo: () => {
        if (index >= 0) insert(snapshot, index);
      },
    });
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sortable-row${isDragging ? " is-dragging" : ""}${field.hidden ? " hidden-node" : ""}`}
      onFocus={onFocus}
    >
      <button type="button" className="drag-handle" aria-label="Drag to reorder" title="Drag to reorder" {...attributes} {...listeners}>
        <GripVertical />
      </button>
      <div className="contact-card">
        <div className="contact-row">
          <span className="contact-icon" aria-hidden="true">
            <FieldIcon field={field} />
          </span>
          <AutoTextarea
            singleLine
            className="auto-text"
            aria-label="Contact label"
            placeholder="Email, phone, link, location…"
            value={field.label}
            onChange={(e) => update(field.id, { label: e.target.value })}
          />
          <IconButton
            label={field.url ? `Link: ${field.url}` : "Add a link"}
            active={!!field.url || showUrl}
            aria-expanded={showUrl}
            onClick={() => setShowUrl((v) => !v)}
          >
            <Link2 />
          </IconButton>
          <HideToggle hidden={field.hidden} onToggle={() => toggle(field.id)} />
          <Menu trigger={<IconButton label="Contact field actions"><Ellipsis /></IconButton>}>
            <MenuItem
              icon={<Plus />}
              onSelect={() => {
                const id = add(field.id);
                setTimeout(() => setFocus({ kind: "header-field", fieldId: id }), 0);
              }}
            >
              Insert below
            </MenuItem>
            <MenuItem icon={<Copy />} onSelect={() => duplicate(field.id)}>
              Duplicate
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={handleDelete}>
              Delete
            </MenuItem>
          </Menu>
        </div>
        {showUrl && (
          <input
            className="contact-url"
            aria-label="Contact link"
            placeholder="https://…, mailto:…, or tel:…"
            value={field.url ?? ""}
            autoFocus
            onChange={(e) => update(field.id, { url: e.target.value || undefined })}
            onKeyDown={(e) => e.key === "Enter" && setShowUrl(false)}
          />
        )}
      </div>
    </div>
  );
});

export function HeaderEditor() {
  const resume = useCurrentResume();
  const updateHeader = useResumeStore((s) => s.updateHeader);
  const addHeaderField = useResumeStore((s) => s.addHeaderField);
  const reorderHeaderFields = useResumeStore((s) => s.reorderHeaderFields);
  const setFocus = useUiStore((s) => s.setFocus);

  const sensors = useSensors(
    useSensor(PointerSensor, ROW_DRAG_OPTIONS)
  );
  // Stable array so SortableContext's value (and every field row) isn't rebuilt per render.
  const fieldIds = useMemo(
    () => resume.header.fields.map((f) => f.id),
    [resume.header.fields]
  );

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = resume.header.fields.map((f) => f.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, String(active.id));
    reorderHeaderFields(next);
  };

  return (
    <div className="header-editor" onFocus={() => setFocus({ kind: "header" })}>
      <label className="input-label" htmlFor="full-name">
        Full name
      </label>
      <input
        id="full-name"
        className="name-input"
        value={resume.header.fullName}
        placeholder="Your name"
        onChange={(e) => updateHeader({ fullName: e.target.value })}
      />

      <div className="contact-title">
        <span className="input-label">Contact details</span>
        <IconButton
          label="Add contact field"
          onClick={() => {
            const id = addHeaderField();
            setTimeout(() => setFocus({ kind: "header-field", fieldId: id }), 0);
          }}
        >
          <Plus />
        </IconButton>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fieldIds} strategy={verticalListSortingStrategy}>
          {resume.header.fields.map((f) => (
            <HeaderFieldRow key={f.id} field={f} />
          ))}
        </SortableContext>
      </DndContext>
    </div>
  );
}
