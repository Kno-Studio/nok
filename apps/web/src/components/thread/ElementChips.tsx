import type { PageElement } from "@nok/contracts";
import { Chip } from "@nok/ui/components/chip";
import { MousePointerClick } from "lucide-react";

/** What the user pointed at on a page, for a message. */
export function ElementChips({
  elements,
  onRemove,
}: {
  elements: PageElement[];
  onRemove?: (index: number) => void;
}) {
  if (elements.length === 0) return null;
  return (
    <ul aria-label="Pointed at" className="flex flex-wrap gap-2">
      {elements.map((element, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the same thing can be pointed at twice.
        <li key={i} className="flex">
          <Chip
            icon={<MousePointerClick strokeWidth={1.75} />}
            title={`${element.selector}\n${element.url}`}
            removeLabel={`Remove ${element.label}`}
            onRemove={onRemove && (() => onRemove(i))}
          >
            {element.label}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
