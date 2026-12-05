import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button, Modal } from "../components/ui";
import {
  getPendingConflict,
  resolveConflictDownloadBackup,
  resolveConflictKeepLocal,
  resolveConflictUseCloud,
  subscribeConflict,
  type PendingConflict,
} from "./syncController";

/**
 * Conflict_Prompt (design §"5. UI surface" → "Conflict_Prompt", Req 5.3–5.7).
 *
 * A real modal — not a toast. The toast queue auto-dismisses after 6 s and a
 * toast carries only an optional `undo`, so it can't host three durable
 * choices. This dialog surfaces the Cloud_Newer_Condition and offers the user
 * Keep local / Use cloud / Download backup, each wired straight to the
 * controller's resolution handlers.
 *
 * Writes are blocked while the prompt is open purely by its existence: the
 * controller defers every write as long as `pendingConflict` is non-null
 * (`writesAllowed()` returns false), so this component renders the choice and
 * does nothing to the store or the row itself.
 *
 * Mounted at the app root by task 5.3.
 */
export function ConflictPrompt() {
  // Mirror the controller's conflict state into React state so the modal
  // mounts/unmounts as the controller opens/closes the prompt.
  const [conflict, setConflict] = useState<PendingConflict | null>(() =>
    getPendingConflict()
  );

  useEffect(() => {
    // subscribeConflict calls back once immediately with the current value, so
    // this also seeds the initial state on mount.
    return subscribeConflict(setConflict);
  }, []);

  const cloudVariants = conflict?.cloudPayload.variants.length ?? 0;
  const localVariants = conflict?.localSlice.variants.length ?? 0;
  const plural = (n: number) => `${n} variant${n === 1 ? "" : "s"}`;

  // Not dismissable: the user has to pick, and nothing syncs until they do.
  return (
    <Modal
      open={conflict !== null}
      onOpenChange={() => {}}
      dismissable={false}
      title="The cloud copy is newer"
      description="Your cloud library changed since this device last synced. Choose which copy to keep. Nothing is written until you pick."
      footer={
        <>
          <Button variant="ghost" onClick={resolveConflictDownloadBackup}>
            <Download />
            Back up this device
          </Button>
          <span className="modal-footer-spacer" />
          <Button variant="outline" onClick={resolveConflictUseCloud}>
            Use cloud copy
          </Button>
          <Button variant="primary" autoFocus onClick={() => void resolveConflictKeepLocal()}>
            Keep local copy
          </Button>
        </>
      }
    >
      <p className="modal-meta">
        Cloud: {plural(cloudVariants)} · This device: {plural(localVariants)}
      </p>
    </Modal>
  );
}
