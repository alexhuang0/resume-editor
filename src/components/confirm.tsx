import { Button, Modal } from "./ui";
import { settleConfirm, useConfirmStore } from "./confirmStore";

export function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  return (
    <Modal
      open={request !== null}
      onOpenChange={(open) => !open && settleConfirm(false)}
      title={request?.title ?? ""}
      description={request?.description}
      footer={
        <>
          <Button variant="outline" onClick={() => settleConfirm(false)}>
            Cancel
          </Button>
          <Button variant={request?.danger ? "danger" : "primary"} onClick={() => settleConfirm(true)} autoFocus>
            {request?.confirmLabel ?? "Confirm"}
          </Button>
        </>
      }
    />
  );
}
