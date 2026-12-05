import { useCallback, useLayoutEffect, useRef } from "react";
import type { TextareaHTMLAttributes } from "react";

/**
 * A textarea that grows and shrinks to fit its content, so a multi-line bullet
 * is fully visible without scrolling inside a one-line box or dragging a resize
 * handle. It is otherwise a drop-in for `<textarea>`: every prop (className,
 * value, onChange, onFocus, placeholder, aria-*, ...) is forwarded.
 *
 * How the auto-grow works: when `value` changes we reset the element's height
 * to `auto` (so `scrollHeight` reflects the content, not the previous box) and
 * then set it to `scrollHeight`. A `useLayoutEffect` runs this before paint, so
 * the box never flashes at the wrong height. It is keyed on `value` alone, so a
 * re-render caused by some OTHER field changing costs this one nothing.
 *
 * `ref` is accepted and merged, so callers that need the node (focus, drag)
 * still get it.
 */
type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** An optional external ref; merged with the internal measuring ref. */
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  /**
   * For one-line fields (headings, dates, names): long text still wraps on
   * screen, but a plain Enter is swallowed so no newline lands in the data.
   * Mod+Enter still reaches the document-level shortcuts.
   */
  singleLine?: boolean;
};

export function AutoTextarea({ textareaRef, value, singleLine, onKeyDown, ...rest }: Props) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  // Measure only when THIS field's value changes (which also covers mount).
  // Reading `scrollHeight` forces a synchronous layout, so it must never run
  // from something that fires on every render: with ~100 fields on screen, a
  // measure-per-render turned each keystroke into ~100 forced layouts.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    // Collapse first so scrollHeight measures the content, then grow to fit.
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // Stable identity: React re-invokes a changed ref callback on every render
  // (old ref with null, new ref with the node), so an inline function here
  // would run for every field on every keystroke.
  const setRef = useCallback(
    (el: HTMLTextAreaElement | null) => {
      innerRef.current = el;
      if (typeof textareaRef === "function") textareaRef(el);
      else if (textareaRef) {
        (textareaRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = el;
      }
    },
    [textareaRef]
  );

  return (
    <textarea
      {...rest}
      value={value}
      rows={1}
      ref={setRef}
      onKeyDown={(e) => {
        if (singleLine && e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
        onKeyDown?.(e);
      }}
    />
  );
}
