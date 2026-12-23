import { toast } from "@nok/ui/components/sonner";

export const copyText = (text: string, what = "Message") =>
  navigator.clipboard.writeText(text).then(
    () => toast(`${what} copied`),
    () => toast(`Couldn't copy the ${what.toLowerCase()}`),
  );
