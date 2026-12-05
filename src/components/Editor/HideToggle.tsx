import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "../ui";

type Props = {
  hidden?: boolean;
  onToggle: () => void;
  title?: string;
};

export function HideToggle({ hidden, onToggle, title }: Props) {
  return (
    <IconButton
      label={title ?? (hidden ? "Show" : "Hide")}
      aria-pressed={!!hidden}
      active={hidden}
      onClick={onToggle}
    >
      {hidden ? <EyeOff /> : <Eye />}
    </IconButton>
  );
}
