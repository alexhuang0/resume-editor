import { renderInline } from "../utils/inlineMarkdown";
import { Modal } from "./ui";

/** Keep in step with README.md → "Text formatting quick reference". */
const FORMATTING: { syntax: string; sample: string; note?: string }[] = [
  { syntax: "**bold**", sample: "**bold**" },
  { syntax: "*italic*", sample: "*italic*" },
  { syntax: "[text](https://url)", sample: "[link](https://example.com)", note: "Bare domains get https://" },
  { syntax: "[:link:](https://url)", sample: "Project [:link:](https://example.com)", note: "Icon-only link" },
  { syntax: "[:github:](https://url)", sample: "Project [:github:](https://github.com/you)", note: "GitHub logo; also :linkedin:" },
  { syntax: "!!text!!", sample: "**Heading !!unbolded!!**", note: "Normal weight inside bold text" },
  { syntax: "\\*  \\!  \\[  \\\\", sample: "**A\\* search**", note: "Literal character, not formatting" },
];

const SHORTCUTS: [string, string][] = [
  ["Add bullet, or contact field below", "Ctrl/⌘ + Enter"],
  ["Add item", "Ctrl/⌘ + Shift + Enter"],
  ["Duplicate what's focused", "Ctrl/⌘ + D"],
  ["Hide / show what's focused", "Ctrl/⌘ + H"],
  ["Move what's focused up / down", "Ctrl/⌘ + ↑ / ↓"],
];

export function HelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Formatting & shortcuts" wide>
      <h3 className="help-heading">Formatting in any text box</h3>
      <table className="help-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Result</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {FORMATTING.map((f) => (
            <tr key={f.syntax}>
              <td>
                <code>{f.syntax}</code>
              </td>
              <td className="help-sample">{renderInline(f.sample)}</td>
              <td className="help-note">{f.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="help-note">
        Formats don't nest, and bold or italic text can't contain an unescaped <code>*</code>.
      </p>

      <h3 className="help-heading">Keyboard shortcuts</h3>
      <p className="help-note">They act on the field you're editing.</p>
      {SHORTCUTS.map(([label, keys]) => (
        <div className="shortcut-row" key={label}>
          <span>{label}</span>
          <kbd>{keys}</kbd>
        </div>
      ))}
    </Modal>
  );
}
