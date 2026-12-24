import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Toasts: a floating layer, so the one place besides menus and dialogs with a shadow. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-80 items-start gap-2 rounded-row bg-raised p-3 text-sm text-fg shadow-float",
          title: "font-semibold text-fg",
          description: "text-fg-3",
          actionButton:
            "ml-auto h-control shrink-0 rounded-control bg-action px-2 text-xs font-semibold text-on-action",
          cancelButton: "h-control shrink-0 rounded-control px-2 text-xs text-fg-2 hover:bg-hover",
        },
      }}
      {...props}
    />
  );
}

export { toast } from "sonner";
export { Toaster };
