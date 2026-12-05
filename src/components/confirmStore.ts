import { create } from "zustand";

/**
 * A styled replacement for `window.confirm`. Call `confirmAction({...})` from
 * any handler and await the answer; `<ConfirmHost />` (confirm.tsx) (mounted once at the app
 * root) renders the dialog. Not persisted, never exported.
 */
type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
};

export const useConfirmStore = create<{ request: ConfirmRequest | null }>(() => ({
  request: null,
}));

export function confirmAction(opts: Omit<ConfirmRequest, "resolve">): Promise<boolean> {
  // A second request while one is open resolves the first as cancelled, so no
  // caller is left awaiting forever.
  useConfirmStore.getState().request?.resolve(false);
  return new Promise((resolve) => {
    useConfirmStore.setState({ request: { ...opts, resolve } });
  });
}

export function settleConfirm(ok: boolean) {
  const { request } = useConfirmStore.getState();
  useConfirmStore.setState({ request: null });
  request?.resolve(ok);
}
