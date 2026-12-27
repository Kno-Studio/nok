import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const toggleVariants = cva(
  "group/toggle inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-fg-3 transition-colors duration-150 outline-none hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40 data-pressed:bg-hover data-pressed:text-ink [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-transparent",
      },
      size: {
        default: "h-control rounded-control px-2 text-xs",
        // Sits among menus that highlight on hover, so on has to look like more than that.
        chip: "h-row rounded-control px-1.5 text-sm data-pressed:bg-ink data-pressed:text-on-ink data-pressed:hover:bg-ink data-pressed:hover:text-on-ink",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };
