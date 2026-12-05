import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Shared UI primitives for the app chrome. Styling lives in app.css under the
 * matching class names; nothing here is ever printed (the résumé itself is
 * rendered by ResumePreview with resume.css).
 */

type ButtonVariant = "primary" | "outline" | "ghost" | "danger";

export function Button({
  variant = "outline",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} btn-${size} ${className}`}
      {...rest}
    />
  );
}

/** A square icon-only button. `label` is both the tooltip and the accessible name. */
export function IconButton({
  label,
  className = "",
  active,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      className={`tool-button${active ? " is-active" : ""} ${className}`}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------------
// Dropdown menu
// ---------------------------------------------------------------------------

/**
 * A dropdown menu. `modal={false}` is deliberate: a modal menu locks pointer
 * events on <body>, and opening a dialog from one of its items leaves that lock
 * stuck. Non-modal menus still close on outside click and Escape.
 */
export function Menu({
  trigger,
  children,
  align = "end",
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align={align} sideOffset={4} collisionPadding={8}>
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({
  icon,
  children,
  onSelect,
  danger,
  disabled,
  title,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <DropdownMenu.Item
      className={`menu-item${danger ? " is-danger" : ""}`}
      onSelect={onSelect}
      disabled={disabled}
      title={title}
    >
      {icon}
      <span>{children}</span>
    </DropdownMenu.Item>
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="menu-separator" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <DropdownMenu.Label className="menu-label">{children}</DropdownMenu.Label>;
}

// ---------------------------------------------------------------------------
// Modal dialog
// ---------------------------------------------------------------------------

/**
 * An accessible modal (focus trap, Escape, labelled title). Pass
 * `dismissable={false}` when the user must pick an action: Escape and outside
 * clicks are then ignored.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  dismissable = true,
  wide,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  dismissable?: boolean;
  wide?: boolean;
}) {
  const block = (e: Event) => {
    if (!dismissable) e.preventDefault();
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => (dismissable || o) && onOpenChange(o)}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className={`modal${wide ? " modal-wide" : ""}`}
          onEscapeKeyDown={block}
          onInteractOutside={block}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <Dialog.Title className="modal-title">{title}</Dialog.Title>
          {description && (
            <Dialog.Description className="modal-description">{description}</Dialog.Description>
          )}
          {children && <div className="modal-body">{children}</div>}
          {footer && <div className="modal-footer">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ---------------------------------------------------------------------------
// Segmented control
// ---------------------------------------------------------------------------

/** Two or three mutually exclusive options, all visible at once. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          className={o.value === value ? "is-on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
