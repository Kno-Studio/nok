import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

/** A single-line field: soft border, darker on focus, like the composer. */
function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-control border border-line bg-surface px-2.5 text-sm text-ink outline-none transition-colors duration-150 placeholder:text-fg-placeholder focus:border-line-strong focus-visible:outline-none aria-invalid:border-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
