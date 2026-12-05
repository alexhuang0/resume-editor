import { memo, useState } from "react";
import {
  Copy,
  Download,
  Ellipsis,
  FileJson,
  FileText,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useResumeStore } from "../store/resumeStore";
import { useUiStore } from "../store/uiStore";
import type { BankItem, Resume } from "../store/schema";
import { BankPanel } from "./Bank/BankPanel";
import {
  exportLibraryAsJsonFile,
  exportResumeAsJsonFile,
  parseImport,
  pickJsonFile,
  readFileAsText,
} from "../exporters/importExport";
import { withDivergence } from "../store/reconcile";
import { buildTailoringPrompt } from "../store/tailoringPrompt";
import { AccountControl } from "../sync/AccountControl";
import { confirmAction } from "./confirmStore";
import { Button, IconButton, Menu, MenuItem, MenuSeparator, Modal } from "./ui";

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a short date. */
function editedLabel(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return "Edited just now";
  if (mins < 60) return `Edited ${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Edited ${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `Edited ${days} d ago`;
  return `Edited ${new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

type PendingImport =
  | { kind: "library"; variants: Resume[]; bank: BankItem[]; diverged: number }
  | { kind: "resume"; resume: Resume; diverged: number }
  | { kind: "error"; messages: string[] };

type NameDialog = { mode: "new" } | { mode: "duplicate"; sourceId: string };

function VariantsSidebarImpl() {
  const sidebarMode = useUiStore((s) => s.sidebarMode);
  return (
    <div className="sidebar-content">
      <div className="sidebar-scroll">{sidebarMode === "bank" ? <BankPanel /> : <VariantList />}</div>
      <div className="sidebar-bottom">
        {sidebarMode === "variants" && <LibraryActions />}
        <AccountControl />
      </div>
    </div>
  );
}

/** No props: skip the re-render that every editor keystroke would otherwise cause. */
export const VariantsSidebar = memo(VariantsSidebarImpl);

function VariantList() {
  const variants = useResumeStore((s) => s.variants);
  const bank = useResumeStore((s) => s.bank);
  const currentId = useResumeStore((s) => s.currentVariantId);
  const setCurrent = useResumeStore((s) => s.setCurrentVariant);
  const createVariant = useResumeStore((s) => s.createVariant);
  const duplicate = useResumeStore((s) => s.duplicateVariant);
  const deleteVariant = useResumeStore((s) => s.deleteVariant);
  const rename = useResumeStore((s) => s.renameVariant);

  const [renaming, setRenaming] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null);
  const [dialogName, setDialogName] = useState("");

  const startRename = (v: Resume) => {
    setRenaming(v.id);
    setDraftName(v.name);
  };

  const submitRename = (id: string) => {
    const name = draftName.trim();
    if (name) rename(id, name);
    setRenaming(null);
  };

  const openNameDialog = (dialog: NameDialog) => {
    const source = dialog.mode === "duplicate" ? variants.find((v) => v.id === dialog.sourceId) : undefined;
    setDialogName(source ? `${source.name} copy` : "");
    setNameDialog(dialog);
  };

  const submitNameDialog = () => {
    const name = dialogName.trim();
    if (!name || !nameDialog) return;
    if (nameDialog.mode === "new") {
      createVariant(name);
    } else {
      const id = duplicate(nameDialog.sourceId);
      if (id) rename(id, name);
    }
    setNameDialog(null);
  };

  const confirmDelete = async (v: Resume) => {
    const ok = await confirmAction({
      title: `Delete "${v.name}"?`,
      description: "This variant is removed for good. Other variants and the item bank are not affected.",
      confirmLabel: "Delete variant",
      danger: true,
    });
    if (ok) deleteVariant(v.id);
  };

  return (
    <>
      <div className="sidebar-heading">
        <span>Variants</span>
        <span className="node-count">{variants.length}</span>
      </div>
      {variants.map((v) => {
        const active = v.id === currentId;
        return (
          <div key={v.id} className={`variant-row${active ? " active" : ""}`}>
            {renaming === v.id ? (
              <input
                className="rename-input"
                aria-label="Variant name"
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => submitRename(v.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitRename(v.id);
                  if (e.key === "Escape") setRenaming(null);
                }}
              />
            ) : (
              <button
                type="button"
                className="variant-select"
                aria-current={active ? "true" : undefined}
                onClick={() => setCurrent(v.id)}
                onDoubleClick={() => startRename(v)}
                title="Double-click to rename"
              >
                <FileText />
                <span className="variant-text">
                  <span className="variant-label">{v.name}</span>
                  <span className="variant-meta">{editedLabel(v.updatedAt)}</span>
                </span>
              </button>
            )}
            <Menu
              align="start"
              trigger={
                <IconButton label={`Actions for ${v.name}`} className="variant-menu">
                  <Ellipsis />
                </IconButton>
              }
            >
              <MenuItem icon={<Pencil />} onSelect={() => startRename(v)}>
                Rename
              </MenuItem>
              <MenuItem icon={<Copy />} onSelect={() => openNameDialog({ mode: "duplicate", sourceId: v.id })}>
                Duplicate
              </MenuItem>
              <MenuItem icon={<FileJson />} onSelect={() => exportResumeAsJsonFile(v, bank)}>
                Export JSON
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                icon={<Trash2 />}
                danger
                disabled={variants.length === 1}
                title={variants.length === 1 ? "The last variant can't be deleted" : undefined}
                onSelect={() => void confirmDelete(v)}
              >
                Delete
              </MenuItem>
            </Menu>
          </div>
        );
      })}
      <Button variant="outline" className="dashed-button" onClick={() => openNameDialog({ mode: "new" })}>
        <Plus />
        New variant
      </Button>

      <Modal
        open={nameDialog !== null}
        onOpenChange={(open) => !open && setNameDialog(null)}
        title={nameDialog?.mode === "duplicate" ? "Duplicate variant" : "New variant"}
        description={
          nameDialog?.mode === "duplicate"
            ? "Copies every section, item and bullet, including hidden ones."
            : "Starts from the sample résumé."
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitNameDialog();
          }}
        >
          <input
            autoFocus
            aria-label="Variant name"
            className="dialog-input"
            placeholder="e.g. Stripe – Backend Engineer"
            value={dialogName}
            onChange={(e) => setDialogName(e.target.value)}
          />
          <div className="modal-footer">
            <Button variant="outline" onClick={() => setNameDialog(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!dialogName.trim()}>
              {nameDialog?.mode === "duplicate" ? "Duplicate" : "Create"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function LibraryActions() {
  const variants = useResumeStore((s) => s.variants);
  const bank = useResumeStore((s) => s.bank);
  const currentId = useResumeStore((s) => s.currentVariantId);
  const replaceVariant = useResumeStore((s) => s.replaceVariant);
  const addVariant = useResumeStore((s) => s.addVariant);
  const replaceLibrary = useResumeStore((s) => s.replaceLibrary);
  const pushToast = useUiStore((s) => s.pushToast);
  const [pending, setPending] = useState<PendingImport | null>(null);

  const current = variants.find((v) => v.id === currentId);

  const startImport = async () => {
    const file = await pickJsonFile();
    if (!file) return;
    const raw = await readFileAsText(file);
    // The store's bank is passed as a thunk that only a single-variant import
    // calls (reconciled against the bank you have now). A library import brings
    // its own bank and is reconciled against that, never this one.
    setPending(parseImport(raw, { getCurrentBank: () => useResumeStore.getState().bank }));
  };

  const finishImport = (mode: "replace-library" | "overwrite" | "add") => {
    if (!pending || pending.kind === "error") return;
    if (pending.kind === "library") {
      // Variants and the file's bank go in together; the old bank is replaced.
      replaceLibrary(pending.variants, pending.bank);
      pushToast({ message: withDivergence(`Imported ${pending.variants.length} variants`, pending.diverged) });
    } else if (mode === "overwrite" && current) {
      // A single variant never replaces the store's bank.
      replaceVariant(current.id, pending.resume);
      pushToast({ message: withDivergence(`Overwrote "${current.name}"`, pending.diverged) });
    } else {
      addVariant(pending.resume);
      pushToast({ message: withDivergence(`Added "${pending.resume.name}"`, pending.diverged) });
    }
    setPending(null);
  };

  const copyTailoringPrompt = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(buildTailoringPrompt(current, bank));
      pushToast({ message: "Tailoring prompt copied" });
    } catch {
      // Clipboard can be unavailable (no permission, insecure context, older
      // browser). Surface it rather than letting the rejection go unhandled.
      pushToast({ message: "Couldn't copy to the clipboard" });
    }
  };

  return (
    <>
      <button
        type="button"
        className="sidebar-action"
        onClick={copyTailoringPrompt}
        disabled={!current}
        title="Copy the tailoring rules plus this variant's JSON, to paste into Claude with a job posting"
      >
        <Sparkles />
        Copy tailoring prompt
      </button>
      <button type="button" className="sidebar-action" onClick={startImport}>
        <Upload />
        Import JSON
      </button>
      <button
        type="button"
        className="sidebar-action"
        onClick={() => exportLibraryAsJsonFile(variants, bank)}
        title="Download every variant and the item bank as one file"
      >
        <Download />
        Export all (backup)
      </button>

      <Modal
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={
          pending?.kind === "error"
            ? "Couldn't import that file"
            : pending?.kind === "library"
              ? "Replace your library?"
              : "Import variant"
        }
        description={
          pending?.kind === "library"
            ? `The file has ${pending.variants.length} variants and ${pending.bank.length} bank entries. Importing replaces every variant and the bank you have now.`
            : pending?.kind === "resume"
              ? `"${pending.resume.name}" can replace the variant you have open${current ? ` ("${current.name}")` : ""} or be added as a new one.`
              : undefined
        }
        footer={
          pending?.kind === "error" ? (
            <Button variant="primary" onClick={() => setPending(null)}>
              Close
            </Button>
          ) : pending?.kind === "library" ? (
            <>
              <Button variant="outline" onClick={() => exportLibraryAsJsonFile(variants, bank)}>
                Back up current first
              </Button>
              <Button variant="danger" onClick={() => finishImport("replace-library")}>
                Replace library
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: `Overwrite "${current?.name}"?`,
                    description: "Its current content is replaced by the file. This can't be undone.",
                    confirmLabel: "Overwrite",
                    danger: true,
                  });
                  if (ok) finishImport("overwrite");
                }}
              >
                Replace open variant
              </Button>
              <Button variant="primary" onClick={() => finishImport("add")}>
                Add as new
              </Button>
            </>
          )
        }
      >
        {pending?.kind === "error" && (
          <ul className="error-list">
            {pending.messages.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
