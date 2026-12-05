import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  EyeOff,
  FileJson,
  FileText,
  GripVertical,
  Keyboard,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  TriangleAlert,
} from "lucide-react";
import { useResumeStore, useCurrentResume } from "./store/resumeStore";
import { collapseTargets } from "./store/collapseTargets";
import { useUiStore } from "./store/uiStore";
import type { PaneId, SidebarMode } from "./store/uiStore";
import { VariantsSidebar } from "./components/VariantsSidebar";
import { HeaderEditor } from "./components/Editor/HeaderEditor";
import { SectionList } from "./components/Editor/SectionList";
import { ResumePreview } from "./components/Preview/ResumePreview";
import { pageFitLabel } from "./components/Preview/previewScale";
import type { Zoom } from "./components/Preview/previewScale";
import { Toasts } from "./components/Toasts";
import { ConfirmHost } from "./components/confirm";
import { PANE_DRAG_OPTIONS } from "./components/dndSensors";
import { HelpDialog } from "./components/HelpDialog";
import { IconButton, Menu, MenuItem, MenuLabel, Segmented } from "./components/ui";
import { ConflictPrompt } from "./sync/ConflictPrompt";
import { useAuth } from "./sync/useAuth";
import { startController, stopController } from "./sync/syncController";
import { useEditorShortcuts } from "./hooks/useShortcuts";
import { exportMarkdownFile, exportResumeAsJsonFile } from "./exporters/importExport";
import { resumeToMarkdown } from "./exporters/toMarkdown";
import type { FontChoice, Resume } from "./store/schema";

const PANE_LABELS: Record<PaneId, string> = {
  sidebar: "Library",
  editor: "Editor",
  preview: "Preview",
};

type SortablePaneProps = {
  id: PaneId;
  minimized: boolean;
  /**
   * Explicit width in px from `uiStore.paneWidths`, or `undefined` for flex
   * sizing (1.2). See the `flex` line in the style object below.
   */
  width: number | undefined;
  /** Narrow screens show one pane at a time; this one is not it. */
  mobileHidden: boolean;
  onToggleMinimize: () => void;
  /** Replaces the plain pane name in the top bar. */
  title?: React.ReactNode;
  /** Controls on the right of the top bar, before the minimize button. */
  actions?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Resize floors in px, so no pane can be dragged to zero (1.3).
 *
 * `editor` mirrors `.pane-editor { min-width: 420px }` in app.css and must stay
 * in step with it: the CSS refuses to honor anything smaller, so a lower floor
 * here would write a width the pane ignores and the divider would visibly
 * desync from the pane edge. The other two declare no `min-width`, so these are
 * floors rather than mirrors — both sit below their flex basis (`sidebar` 240px,
 * `preview` auto) so those panes can still be narrowed, just not to nothing.
 */
const PANE_MIN_WIDTH_PX: Record<PaneId, number> = {
  sidebar: 160,
  editor: 420,
  preview: 240,
};

/**
 * Travel below this many px in a single gesture counts as a click, not a drag.
 *
 * This is what keeps the double-click reset (1.2) from fighting the drag (1.1):
 * a double-click is two full pointerdown/pointerup pairs, and a hand resting on
 * a mouse jitters a pixel or two between them, so without a slop band the reset
 * gesture would also write a width on its way through.
 */
const DIVIDER_CLICK_SLOP_PX = 3;

/**
 * The zoom control's options (2.2), Fit first because it is the default.
 *
 * `Zoom` is half string and half number, and a `<select>` only speaks strings,
 * so the mapping is a lookup table rather than a cast: `String(0.5)` round-trips
 * through `Number` fine, but a table keeps the parse total — an unrecognized
 * value falls back to Fit instead of becoming `NaN` and scaling the page away.
 */
const ZOOM_OPTIONS: { value: string; label: string; zoom: Zoom }[] = [
  { value: "fit", label: "Fit", zoom: "fit" },
  { value: "0.5", label: "50%", zoom: 0.5 },
  { value: "0.75", label: "75%", zoom: 0.75 },
  { value: "1", label: "100%", zoom: 1 },
];

function zoomOptionValue(zoom: Zoom): string {
  return ZOOM_OPTIONS.find((o) => o.zoom === zoom)?.value ?? "fit";
}

function parseZoomOptionValue(value: string): Zoom {
  return ZOOM_OPTIONS.find((o) => o.value === value)?.zoom ?? "fit";
}

/** In-flight divider drag. Captured on `pointerdown`, cleared on `pointerup`. */
type PaneDrag = {
  /** The pane to the left of the divider — the one whose width we are writing. */
  pane: PaneId;
  /** Pointer x at the start of the gesture. */
  startX: number;
  /** The left pane's laid-out width at the start of the gesture. */
  startWidth: number;
  /** The left pane's own floor. */
  minWidth: number;
  /**
   * Where the *right* pane's floor stops the gesture. Dragging right grows the
   * left pane out of the right pane's width, so clamping only the pane being
   * written would still let its neighbour be squeezed to zero.
   */
  maxWidth: number;
  /**
   * Set once the pointer travels past `DIVIDER_CLICK_SLOP_PX`. Until then the
   * gesture is still a candidate click and writes nothing.
   */
  moved: boolean;
};

/** Hidden nodes in the raw variant, including bullets a linked item hides via its overlay. */
function countHidden(r: Resume | undefined): number {
  if (!r) return 0;
  let n = r.header.fields.filter((f) => f.hidden).length;
  for (const s of r.sections) {
    if (s.hidden) n++;
    for (const i of s.items) {
      if (i.hidden) n++;
      n += i.bullets.filter((b) => b.hidden).length + (i.hiddenBulletIds?.length ?? 0);
    }
  }
  return n;
}

function SortablePane({
  id,
  minimized,
  width,
  mobileHidden,
  onToggleMinimize,
  title,
  actions,
  children,
}: SortablePaneProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const label = PANE_LABELS[id];
  return (
    <div
      ref={setNodeRef}
      style={{
        // dnd-kit's reorder transform shares this object, so the width has to
        // be merged into it rather than replacing it.
        transform: CSS.Transform.toString(transform),
        transition,
        // `0 0` and not `0 1`: a grow or shrink factor would let the flex
        // algorithm move the pane off the width the drag just wrote (1.1).
        // `undefined` lets app.css size an unset pane, so the double-click
        // reset (1.2) is a plain return to that. `.pane-minimized` outranks
        // this with `!important`, so a stored width can't un-collapse a pane.
        flex: width !== undefined ? `0 0 ${width}px` : undefined,
      }}
      className={`pane-wrapper pane-${id}${minimized ? " pane-minimized" : ""}${
        mobileHidden ? " mobile-hidden" : ""
      }${isDragging ? " is-dragging" : ""}`}
    >
      {minimized ? (
        <>
          <IconButton label={`Restore ${label}`} onClick={onToggleMinimize}>
            <PanelLeftOpen />
          </IconButton>
          <span className="vertical-label">{label}</span>
        </>
      ) : (
        <>
          <div className="pane-bar">
            <button
              type="button"
              className="tool-button pane-drag"
              aria-label={`Drag to reorder the ${label} pane`}
              title="Drag to reorder"
              {...attributes}
              {...listeners}
            >
              <GripVertical />
            </button>
            <div className="pane-title">{title ?? <span className="pane-name">{label}</span>}</div>
            {actions}
            <IconButton className="pane-min-btn" label={`Minimize ${label}`} onClick={onToggleMinimize}>
              <PanelLeftClose />
            </IconButton>
          </div>
          <div className="pane-content">{children}</div>
        </>
      )}
    </div>
  );
}

function App() {
  useEditorShortcuts();

  // The app root owns auth resolution and the sync controller's lifecycle.
  // `useAuth()` is idempotent (a module-level guard), so AccountControl calling
  // it too is safe. In Local_Only_Mode it resolves straight to `signed_out`
  // and never subscribes, so no network call fires (Req 8.4).
  const { status, userId } = useAuth();

  // Start the controller when a user is signed in, stop it on sign-out.
  // `startController` is idempotent per user, so a token-refresh re-render
  // can't thrash it. Nothing here gates the editor (Req 1.1–1.3, 1.6, 3.6).
  useEffect(() => {
    if (status === "signed_in" && userId) {
      void startController(userId);
      return () => stopController();
    }
    if (status === "signed_out") {
      stopController();
    }
    return undefined;
  }, [status, userId]);

  const resume = useCurrentResume();
  const rawVariant = useResumeStore(
    (s) => s.variants.find((v) => v.id === s.currentVariantId) ?? s.variants[0]
  );
  const bank = useResumeStore((s) => s.bank);
  const hiddenCount = useMemo(() => countHidden(rawVariant), [rawVariant]);

  // The browser's Save as PDF dialog seeds its filename from the page title,
  // so keep the title on the active variant's name.
  useEffect(() => {
    const previous = document.title;
    document.title = resume.name || "Resume";
    return () => {
      document.title = previous;
    };
  }, [resume.name]);

  const setFont = useResumeStore((s) => s.setFont);
  const paneOrder = useUiStore((s) => s.paneOrder);
  const minimizedPanes = useUiStore((s) => s.minimizedPanes);
  // `setPaneWidth` replaces this object on every pointermove, so subscribing
  // here is what re-renders the panes mid-drag (1.1).
  const paneWidths = useUiStore((s) => s.paneWidths);
  const setPaneOrder = useUiStore((s) => s.setPaneOrder);
  const togglePaneMinimized = useUiStore((s) => s.togglePaneMinimized);
  const setPaneWidth = useUiStore((s) => s.setPaneWidth);
  const previewZoom = useUiStore((s) => s.previewZoom);
  const setPreviewZoom = useUiStore((s) => s.setPreviewZoom);
  // Written by `ResumePreview`'s layout effect. `null` until the first measurement.
  const pageFit = useUiStore((s) => s.pageFit);
  const setAllCollapsed = useUiStore((s) => s.setAllCollapsed);
  const sidebarMode = useUiStore((s) => s.sidebarMode);
  const setSidebarMode = useUiStore((s) => s.setSidebarMode);

  // Narrow screens show one pane at a time. A viewing preference like the
  // rest of the layout: component state, reset on reload.
  const [mobilePane, setMobilePane] = useState<PaneId>("editor");
  const [helpOpen, setHelpOpen] = useState(false);

  // Kept in a ref, not state: the drag writes to `uiStore` on every move, and
  // a second re-render per move buys nothing.
  const paneDrag = useRef<PaneDrag | null>(null);
  // Outlives `paneDrag`, which is cleared on pointerup: `dblclick` fires after
  // the second pointerup of the pair, so this is the only place it can still
  // learn whether that gesture resized anything.
  const lastGestureWasDrag = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, PANE_DRAG_OPTIONS)
  );

  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const divider = e.currentTarget;
    const pane = divider.dataset.leftPane as PaneId | undefined;
    // The divider is rendered as a flex sibling directly after its left pane,
    // so the previous element sibling *is* that pane — and it stays correct
    // when `paneOrder` changes, since the divider moves with it.
    const leftPane = divider.previousElementSibling;
    if (!pane || !(leftPane instanceof HTMLElement)) return;
    if (!leftPane.classList.contains("pane-wrapper")) return;

    // Same reasoning in the other direction: the divider sits directly before
    // the right-hand pane, and `paneOrder` names it, so both stay correct
    // across a reorder.
    const rightPaneEl = divider.nextElementSibling;
    const rightPane = paneOrder[paneOrder.indexOf(pane) + 1];
    const startWidth = leftPane.offsetWidth;
    const minWidth = PANE_MIN_WIDTH_PX[pane];
    const maxWidth =
      rightPane !== undefined && rightPaneEl instanceof HTMLElement
        ? Math.max(
            minWidth,
            startWidth + (rightPaneEl.offsetWidth - PANE_MIN_WIDTH_PX[rightPane])
          )
        : Number.POSITIVE_INFINITY;

    paneDrag.current = {
      pane,
      startX: e.clientX,
      startWidth,
      minWidth,
      maxWidth,
      moved: false,
    };
    // Pointer capture routes every subsequent move/up to the divider itself,
    // so the drag survives the cursor leaving the 6px hit target — no
    // document-level listeners, and nothing to leak on unmount.
    divider.setPointerCapture(e.pointerId);
    // The divider lives outside both panes' DOM subtrees, so this gesture can
    // never reach the `⠿` handle's dnd-kit listeners. Stopping it anyway keeps
    // that true if the tree is ever rearranged; preventDefault suppresses the
    // text selection that otherwise follows the cursor across the panes.
    e.stopPropagation();
    e.preventDefault();
  };

  const handleDividerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = paneDrag.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    // Latching, not per-move: once the gesture is a drag it stays one, so
    // dragging back through the start point keeps writing instead of falling
    // silent in the middle of the stroke.
    if (!drag.moved) {
      if (Math.abs(dx) <= DIVIDER_CLICK_SLOP_PX) return;
      drag.moved = true;
    }
    const next = drag.startWidth + dx;
    // Floor first, ceiling second: `maxWidth` is already floored to `minWidth`
    // at pointerdown, so neither bound can win at the other's expense.
    setPaneWidth(
      drag.pane,
      Math.min(drag.maxWidth, Math.max(drag.minWidth, next))
    );
  };

  const handleDividerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = paneDrag.current;
    if (!drag) return;
    lastGestureWasDrag.current = drag.moved;
    paneDrag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  /**
   * Double-click resets the left pane to flex sizing (1.2).
   *
   * `dblclick` is a high-level event the browser derives from the click pair,
   * so it survives the `preventDefault()` the drag does on `pointerdown`, and
   * it arrives *after* the second pointerup — meaning the clear always lands
   * last and cannot be overwritten by a trailing move.
   */
  const handleDividerDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Two quick resize drags in a row also satisfy the browser's double-click
    // timing. Treating that as a reset would throw away the width the user
    // just dialled in, so an actual drag vetoes the reset.
    if (lastGestureWasDrag.current) {
      lastGestureWasDrag.current = false;
      return;
    }
    const pane = e.currentTarget.dataset.leftPane as PaneId | undefined;
    if (!pane) return;
    setPaneWidth(pane, undefined);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = paneOrder.indexOf(active.id as PaneId);
      const newIdx = paneOrder.indexOf(over.id as PaneId);
      setPaneOrder(arrayMove(paneOrder, oldIdx, newIdx));
    }
  };


  const printResume = () => {
    // A minimized preview has no `.page` mounted, so restore it first and let
    // React render before the print dialog snapshots the document.
    if (minimizedPanes.preview) {
      togglePaneMinimized("preview");
      setTimeout(() => window.print(), 150);
    } else {
      window.print();
    }
  };

  /**
   * Collapse all / Expand all (3.2, 3.3). One click covers both levels because
   * the ids come from the resume model rather than the rendered rows. Writes
   * only to `uiStore`, so the preview and the printed page are untouched.
   */
  const handleSetAllCollapsed = (collapsed: boolean) => {
    const { sectionIds, itemIds } = collapseTargets(resume);
    setAllCollapsed(sectionIds, itemIds, collapsed);
  };

  const panes: Record<PaneId, Omit<SortablePaneProps, "id" | "minimized" | "width" | "mobileHidden" | "onToggleMinimize">> = {
    sidebar: {
      title: (
        <Segmented<SidebarMode>
          label="Library view"
          value={sidebarMode}
          onChange={setSidebarMode}
          options={[
            { value: "variants", label: "Variants" },
            { value: "bank", label: "Item bank" },
          ]}
        />
      ),
      children: <VariantsSidebar />,
    },
    editor: {
      title: (
        <span className="pane-name" title={resume.name}>
          {resume.name}
        </span>
      ),
      actions: (
        <>
          <IconButton label="Collapse all" onClick={() => handleSetAllCollapsed(true)}>
            <ChevronsDownUp />
          </IconButton>
          <IconButton label="Expand all" onClick={() => handleSetAllCollapsed(false)}>
            <ChevronsUpDown />
          </IconButton>
        </>
      ),
      children: (
        <>
          <main className="editor-scroll">
            <HeaderEditor />
            <div className="body-divider" />
            <SectionList />
          </main>
          <div className="editor-footer">
            <span title="Hidden content stays in the JSON but is left out of the preview, PDF and Markdown">
              <EyeOff />
              {hiddenCount} hidden
            </span>
            <button type="button" className="footer-link" onClick={() => setHelpOpen(true)}>
              <Keyboard />
              Formatting &amp; shortcuts
            </button>
          </div>
        </>
      ),
    },
    preview: {
      title: (
        <span className="pane-title-row">
          <span className="pane-name">Preview</span>
          {pageFit && (
            <span
              className={`fit-badge${pageFit.fits ? "" : " warning"}`}
              role="status"
              title="Estimated from the on-screen layout. Print preview may differ by about a line."
            >
              {pageFit.fits ? <Check /> : <TriangleAlert />}
              {pageFitLabel(pageFit)}
            </span>
          )}
        </span>
      ),
      actions: (
        <>
          <Menu
            trigger={
              <button type="button" className="btn btn-outline btn-sm">
                <Download />
                <span className="hide-narrow">Export</span>
                <ChevronDown />
              </button>
            }
          >
            <MenuLabel>{resume.name}</MenuLabel>
            <MenuItem icon={<FileText />} onSelect={() => exportMarkdownFile(resume, resumeToMarkdown(resume))}>
              Markdown
            </MenuItem>
            <MenuItem icon={<FileJson />} onSelect={() => rawVariant && exportResumeAsJsonFile(rawVariant, bank)}>
              JSON (for Claude or re-import)
            </MenuItem>
          </Menu>
          <button type="button" className="btn btn-primary btn-sm" onClick={printResume}>
            <Printer />
            <span className="hide-narrow">Save as PDF</span>
          </button>
        </>
      ),
      children: (
        <div className="preview-pane">
          <div className="preview">
            <ResumePreview resume={resume} />
          </div>
          <div className="preview-bottom">
            <label className="inline-field">
              <span>Font</span>
              <select
                className="inline-select"
                value={resume.font ?? "latin-modern"}
                onChange={(e) => setFont(e.target.value as FontChoice)}
              >
                <option value="latin-modern">Latin Modern (LaTeX)</option>
                <option value="system-serif">Georgia (safest for ATS)</option>
              </select>
            </label>
            <label className="inline-field">
              <span>Zoom</span>
              <select
                className="inline-select"
                value={zoomOptionValue(previewZoom)}
                onChange={(e) => setPreviewZoom(parseZoomOptionValue(e.target.value))}
              >
                {ZOOM_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ),
    },
  };

  return (
    <div className="studio">
      <nav className="mobile-tabs" aria-label="Panes">
        {(["sidebar", "editor", "preview"] as PaneId[]).map((id) => (
          <button
            key={id}
            type="button"
            className={mobilePane === id ? "is-on" : ""}
            aria-pressed={mobilePane === id}
            onClick={() => setMobilePane(id)}
          >
            {PANE_LABELS[id]}
          </button>
        ))}
      </nav>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={paneOrder} strategy={horizontalListSortingStrategy}>
          <div className="workspace">
            {paneOrder.map((paneId, idx) => {
              const nextPaneId = paneOrder[idx + 1];
              // A divider only exists between two adjacent non-minimized panes:
              // none after the last pane, none beside a minimized one (1.1).
              const showDivider =
                nextPaneId !== undefined &&
                !minimizedPanes[paneId] &&
                !minimizedPanes[nextPaneId];
              return (
                <Fragment key={paneId}>
                  <SortablePane
                    id={paneId}
                    minimized={minimizedPanes[paneId]}
                    width={paneWidths[paneId]}
                    mobileHidden={mobilePane !== paneId}
                    onToggleMinimize={() => togglePaneMinimized(paneId)}
                    {...panes[paneId]}
                  />
                  {showDivider && (
                    // Sibling of the pane wrappers, outside either pane's DOM
                    // subtree, so a resize gesture can never reach the grip's
                    // reorder listeners inside a pane bar (1.5).
                    <div
                      className="pane-divider"
                      data-left-pane={paneId}
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize ${PANE_LABELS[paneId]} pane`}
                      onPointerDown={handleDividerPointerDown}
                      onPointerMove={handleDividerPointerMove}
                      onPointerUp={handleDividerPointerUp}
                      onPointerCancel={handleDividerPointerUp}
                      onDoubleClick={handleDividerDoubleClick}
                      title="Drag to resize, double-click to reset"
                    />
                  )}
                </Fragment>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
      <Toasts />
      <ConfirmHost />
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      {/* Renders nothing unless the controller opens a pending conflict
          (design §5 → Conflict_Prompt, Req 5.3–5.7). */}
      <ConflictPrompt />
    </div>
  );
}

export default App;
