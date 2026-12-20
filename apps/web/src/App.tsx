import { TooltipProvider } from "@nok/ui/components/tooltip";
import { Shell } from "@/components/shell/Shell";

export function App() {
  return (
    <TooltipProvider delay={400}>
      <Shell />
    </TooltipProvider>
  );
}
