import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/** Nok buttons: flat, monochrome. Small controls are 26px / 12px / radius 7; send is 34px. */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium outline-none select-none transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-ink text-on-ink hover:bg-ink/85",
        ghost: "text-fg-2 hover:bg-hover hover:text-ink aria-expanded:bg-hover",
        quiet: "font-normal text-fg-muted hover:text-ink aria-expanded:text-ink",
      },
      size: {
        sm: "h-6.5 rounded-control px-2.5 text-xs",
        xs: "h-6 rounded-control px-2.25 text-xs",
        chip: "min-h-7 px-0 text-note",
        "icon-sm": "size-7 rounded-control",
        icon: "size-7.5 rounded-row",
        send: "size-8.5 rounded-send",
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
