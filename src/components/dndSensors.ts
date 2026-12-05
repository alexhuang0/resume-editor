/**
 * Sensor options for dnd-kit, as module-level constants.
 *
 * `useSensor(sensor, options)` memoizes on the identity of `options`. An inline
 * `{ activationConstraint: ... }` literal is a new object every render, so the
 * sensors, the activators and dnd-kit's context values were rebuilt on every
 * render, and every `useSortable` row below re-rendered with them, bypassing
 * `React.memo`. Typing in one bullet re-rendered the whole editor. Keep these
 * references stable.
 */
export const ROW_DRAG_OPTIONS = { activationConstraint: { distance: 4 } } as const;

/** Panes drag from a larger handle, so they need a longer pull before they pick up. */
export const PANE_DRAG_OPTIONS = { activationConstraint: { distance: 8 } } as const;
