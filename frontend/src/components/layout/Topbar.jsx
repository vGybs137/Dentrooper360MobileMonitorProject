import { Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { SimulatedBadge } from "@/components/monitoring/StateBlocks";

/**
 * Sticky application header. `controls` is where the shell places the
 * simulation controls, so every page shares one live-control surface.
 */
export function Topbar({ onOpenNav, controls }) {
  return (
    <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur lg:px-5">
      <button
        type="button"
        onClick={onOpenNav}
        aria-label="Open navigation"
        className="inline-flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:hidden"
      >
        <Menu className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="flex min-w-0 items-center gap-2">
        <SimulatedBadge compact />
        <span className="hidden text-[11px] text-muted-foreground sm:inline">Environment: simulation</span>
        <span className="hidden text-[11px] text-muted-foreground/60 lg:inline">· Times shown in UTC</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {controls}
        <ThemeToggle />
      </div>
    </header>
  );
}