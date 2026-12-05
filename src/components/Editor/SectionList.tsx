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
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useMemo } from "react";
import { Plus } from "lucide-react";
import { useResumeStore, useCurrentResume } from "../../store/resumeStore";
import { SECTION_KINDS } from "../../store/sectionKinds";
import { ROW_DRAG_OPTIONS } from "../dndSensors";
import { Menu, MenuItem } from "../ui";
import { SectionEditor } from "./SectionEditor";

export function SectionList() {
  const resume = useCurrentResume();
  const reorder = useResumeStore((s) => s.reorderSections);
  const addSection = useResumeStore((s) => s.addSection);

  const sensors = useSensors(
    useSensor(PointerSensor, ROW_DRAG_OPTIONS)
  );
  // Stable array so SortableContext's value (and every section) isn't rebuilt per render.
  const sectionIds = useMemo(() => resume.sections.map((s) => s.id), [resume.sections]);

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = resume.sections.map((s) => s.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, String(active.id));
    reorder(next);
  };

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={sectionIds} strategy={verticalListSortingStrategy}>
          {resume.sections.map((s) => (
            <SectionEditor key={s.id} section={s} />
          ))}
        </SortableContext>
      </DndContext>
      <Menu
        align="start"
        trigger={
          <button type="button" className="btn btn-outline btn-md add-section">
            <Plus />
            Add section
          </button>
        }
      >
        {SECTION_KINDS.map((k) => (
          <MenuItem key={k.kind} onSelect={() => addSection(k.kind)}>
            {k.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
