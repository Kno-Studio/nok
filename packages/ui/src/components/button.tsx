import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/** Flat, monochrome buttons. Controls are 26px with 12px text; the composer's send is 34px. */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold outline-none select-none transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-action text-on-action hover:bg-action/85",
        soft: "bg-hover text-fg hover:bg-selected",
        ghost: "font-normal text-fg-2 hover:bg-hover hover:text-ink aria-expanded:bg-hover",
        quiet:
          "font-normal text-fg-3 hover:bg-hover hover:text-fg aria-expanded:bg-hover aria-expanded:text-fg",
      },
      size: {
        sm: "h-control rounded-control px-2 text-xs",
        xs: "h-6 rounded-control px-2 text-xs",
        chip: "h-row rounded-control px-1 text-sm",
        "icon-sm": "size-control rounded-control",
        icon: "size-row rounded-row",
        send: "size-send rounded-row",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  },
);

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
